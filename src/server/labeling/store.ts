import { createHash, randomBytes, randomUUID, timingSafeEqual } from "node:crypto";
import { mkdir, readFile, rename, rm, writeFile } from "node:fs/promises";
import path from "node:path";
import {
  ACNE_CLASSES, SAMPLE_STATUS, type ContributionMeta, type ExpertLabel, type LabelInput, type LabelingStats, type SampleStatus, type SampleView,
} from "@/contracts";
import { consensus, statusOf } from "@/core/labeling/agreement";
import { DEMO_SAMPLES } from "./demo-samples";

/**
 * Consented training photos + expert labels, on this machine only: .dataset/{index.json, images/*.jpg} (git-ignored).
 * Kept apart from .demo-data so `npm run demo:reset` can never delete real contributions.
 */
export const datasetDir = () => process.env.SKINMAP_DATASET_DIR || path.join(process.cwd(), ".dataset");
const indexFile = () => path.join(datasetDir(), "index.json");
const imageFile = (id: string) => path.join(datasetDir(), "images", `${id}.jpg`);

type Meta = Omit<ContributionMeta, "isAdult" | "agreed">;
interface Sample extends Meta { id: string; createdAt: string; withdrawHash: string; labels: ExpertLabel[]; /** drawn by ml/tools/synth_bd.py for demonstrations */ synthetic?: true }
interface Index { version: 1; samples: Sample[]; demoLabels: Record<string, ExpertLabel[]> }

let queue: Promise<unknown> = Promise.resolve();
function serial<T>(fn: () => Promise<T>): Promise<T> {
  const run = queue.then(fn, fn);
  queue = run.catch(() => undefined);
  return run;
}
async function load(): Promise<Index> {
  let raw: string;
  try {
    raw = await readFile(indexFile(), "utf8");
  } catch (e) {
    if ((e as NodeJS.ErrnoException).code === "ENOENT") return { version: 1, samples: [], demoLabels: {} };
    throw e;
  }
  return JSON.parse(raw) as Index; // a damaged index must fail loudly, never be replaced by an empty one
}
async function writeAtomic(file: string, data: string) {
  await mkdir(path.dirname(file), { recursive: true });
  const tmp = `${file}.${process.pid}.tmp`;
  await writeFile(tmp, data);
  await rename(tmp, file);
}
const save = (d: Index) => writeAtomic(indexFile(), JSON.stringify(d));
/** Real faces and drawn ones never meet: the demo expert gets only the drawn, everyone else only the real. */
const poolOf = (d: Index, demoOnly: boolean) => d.samples.filter((s) => !!s.synthetic === demoOnly);
const hash = (s: string) => createHash("sha256").update(s).digest();

/** 70/10/20 by PERSON, so nobody's face is in both training and test data. */
export function splitOf(contributorId: string): "train" | "val" | "test" {
  const b = hash(`split:${contributorId}`)[0] / 256;
  return b < 0.7 ? "train" : b < 0.8 ? "val" : "test";
}

export const labeling = {
  contribute(image: Buffer, meta: ContributionMeta) {
    return serial(async () => {
      const d = await load();
      const id = `s-${randomUUID().slice(0, 13)}`;
      const withdrawToken = randomBytes(16).toString("hex");
      await mkdir(path.join(datasetDir(), "images"), { recursive: true });
      await writeFile(imageFile(id), image, { mode: 0o600 });
      const { consentVersion, contributorId, division, ageBand, faceHeight, aiLesions } = meta;
      d.samples.push({ id, consentVersion, contributorId, division, ageBand, faceHeight, aiLesions, createdAt: new Date().toISOString(), withdrawHash: hash(withdrawToken).toString("hex"), labels: [] });
      await save(d);
      return { id, withdrawToken };
    });
  },

  /** Deletes the photo, its labels and the last export (which may list it). False = unknown id or wrong token. */
  withdraw(id: string, token: string): Promise<boolean> {
    return serial(async () => {
      const d = await load();
      const s = d.samples.find((x) => x.id === id);
      if (!s || !timingSafeEqual(Buffer.from(s.withdrawHash, "hex"), hash(token))) return false;
      await rm(imageFile(id), { force: true });
      await rm(path.join(datasetDir(), "export.json"), { force: true });
      d.samples = d.samples.filter((x) => x.id !== id);
      await save(d);
      return true;
    });
  },

  list(expertId: string, demoOnly = false): Promise<{ samples: SampleView[]; stats: LabelingStats }> {
    return serial(async () => {
      const d = await load();
      const view = (s: { id: string; division: string; ageBand: string; aiLesions: SampleView["aiLesions"] }, labels: ExpertLabel[], createdAt: string, synthetic: boolean): SampleView => ({
        id: s.id, division: s.division, ageBand: s.ageBand, aiLesions: s.aiLesions, createdAt, synthetic,
        status: statusOf(labels), labelCount: labels.length, myLabel: labels.find((l) => l.expertId === expertId) ?? null,
      });
      const pool = poolOf(d, demoOnly);
      const samples = [
        ...pool.map((s) => view(s, s.labels, s.createdAt, !!s.synthetic)),
        ...DEMO_SAMPLES.map((s) => view(s, d.demoLabels[s.id] ?? [], "", true)),
      ];
      const byStatus = Object.fromEntries(SAMPLE_STATUS.map((k) => [k, 0])) as Record<SampleStatus, number>;
      const byFitzpatrick = [0, 0, 0, 0, 0, 0];
      const people = { train: new Set<string>(), val: new Set<string>(), test: new Set<string>() };
      const tones = byFitzpatrick.map(() => new Set<string>());
      for (const s of pool) {
        const st = statusOf(s.labels);
        byStatus[st]++;
        if (st !== "ready") continue;
        const tone = consensus(s.labels).fitzpatrick - 1;
        byFitzpatrick[tone]++;
        tones[tone].add(s.contributorId);
        people[splitOf(s.contributorId)].add(s.contributorId);
      }
      return { samples, stats: { synthetic: demoOnly, total: pool.length, byStatus, byFitzpatrick, contributors: new Set(pool.map((s) => s.contributorId)).size,
        readyPeople: { train: people.train.size, val: people.val.size, test: people.test.size, byTone: tones.map((t) => t.size) } } };
    });
  },

  image(id: string, demoOnly = false): Promise<{ body: Buffer; type: string } | null> {
    return serial(async () => {
      const demo = DEMO_SAMPLES.find((s) => s.id === id);
      if (demo) return { body: Buffer.from(demo.svg), type: "image/svg+xml" };
      if (!poolOf(await load(), demoOnly).some((s) => s.id === id)) return null; // ids come from the index, never from the URL alone
      return { body: await readFile(imageFile(id)), type: "image/jpeg" };
    });
  },

  /** One label per expert; saving again replaces it. */
  label(id: string, expertId: string, input: LabelInput, demoOnly = false): Promise<SampleStatus | null> {
    return serial(async () => {
      const d = await load();
      const real = poolOf(d, demoOnly).find((s) => s.id === id);
      if (!real && !DEMO_SAMPLES.some((s) => s.id === id)) return null;
      const prev = real ? real.labels : (d.demoLabels[id] ?? []);
      const next = [...prev.filter((l) => l.expertId !== expertId), { ...input, expertId, labeledAt: new Date().toISOString() }];
      if (real) real.labels = next; else d.demoLabels[id] = next;
      await save(d);
      return statusOf(next);
    });
  },

  /** Consensus labels of "ready" photos, for ml/acne/train_bd.py: real ones in export.json, drawn ones only ever in export-demo.json. */
  export(demoOnly = false) {
    return serial(async () => {
      const d = await load();
      const images = poolOf(d, demoOnly).filter((s) => statusOf(s.labels) === "ready").map((s) => {
        const c = consensus(s.labels);
        return {
          file: `${s.id}.jpg`, person: hash(`person:${s.contributorId}`).toString("hex").slice(0, 12), split: splitOf(s.contributorId), severity: c.severity, fitzpatrick: c.fitzpatrick, faceHeight: s.faceHeight,
          experts: s.labels.length,
          acne: c.lesions.filter((l) => ACNE_CLASSES.includes(l.cls)),
          pigment: c.lesions.filter((l) => l.cls === "pih" || l.cls === "melasma"),
        };
      });
      const out = { version: 1, exportedAt: new Date().toISOString(), images };
      await writeAtomic(path.join(datasetDir(), demoOnly ? "export-demo.json" : "export.json"), JSON.stringify(out));
      return out;
    });
  },
};
