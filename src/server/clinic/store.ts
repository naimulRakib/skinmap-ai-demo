import { mkdir, readFile, rename, writeFile, rm } from "node:fs/promises";
import path from "node:path";
import { createHash, randomUUID } from "node:crypto";
import type { Consultation, ConsultationCreate, Patient, ShareRequest } from "@/contracts";
import { buildCohort } from "./cohort";
import { all, one, run, tx } from "@/server/db";
import { computeDays, isoDay, type RawDay } from "./days";

/**
 * Clinic store, in two places that never mix:
 *  - real people (signed-in users who shared) are in the database;
 *  - the synthetic cohort and demo personas are in one JSON file (default .demo-data/clinic.json, git-ignored), rebuilt for the
 *    current date on first use each day and deleted by `npm run demo:reset`.
 * Writes are serialised in-process and atomic (temp file + rename), so a crash never leaves half a file.
 */

interface ClinicFile {
  version: 1;
  generatedFor: string;
  patients: Patient[];
  consultations: Consultation[];
}

const dataDir = () => process.env.CLINIC_DATA_DIR || path.join(process.cwd(), ".demo-data");
const filePath = () => path.join(dataDir(), "clinic.json");
const today = () => isoDay(Date.now());
/** Bangladesh calendar day of a measurement, to match the check-in days the app sends */
const bdDay = (ms: number) => isoDay(ms + 6 * 3_600_000);
/** Hashed whole: two users can never end up as the same patient, and the id does not reveal the share secret. */
const liveId = (shareId: string) => `live-${createHash("sha256").update(shareId).digest("hex").slice(0, 16)}`;

let queue: Promise<unknown> = Promise.resolve();
function serial<T>(fn: () => Promise<T>): Promise<T> {
  const run = queue.then(fn, fn);
  queue = run.catch(() => undefined);
  return run;
}

async function load(): Promise<ClinicFile> {
  let data: ClinicFile | null = null;
  try {
    data = JSON.parse(await readFile(filePath(), "utf8")) as ClinicFile;
  } catch {
    data = null; // missing or unreadable: start fresh
  }
  const day = today();
  if (!data || data.version !== 1) {
    data = { version: 1, generatedFor: day, patients: buildCohort(day), consultations: [] };
    await save(data);
  } else if (data.generatedFor !== day) {
    data = { ...data, generatedFor: day, patients: [...buildCohort(day), ...data.patients.filter((p) => p.live)] };
    await save(data);
  }
  return data;
}

async function save(data: ClinicFile): Promise<void> {
  await mkdir(dataDir(), { recursive: true });
  const tmp = `${filePath()}.${process.pid}.tmp`;
  await writeFile(tmp, JSON.stringify(data));
  await rename(tmp, filePath());
}

const parse = <T>(r: { data: string }) => JSON.parse(r.data) as T;
const realPatient = (id: string) => { const r = one<{ data: string }>("SELECT data FROM clinic_patients WHERE id = ?", id); return r ? parse<Patient>(r) : null; };

/** Applies a doctor's changes to a plan (they bypass the freeze). */
function applyChanges(p: Patient, input: ConsultationCreate) {
  if (!input.routineChanges.length) return;
  let steps = [...p.routine.steps];
  for (const ch of input.routineChanges) {
    if (ch.action === "add") {
      if (!steps.some((s) => s.blockId === ch.blockId && s.period === ch.period)) {
        const n = steps.filter((s) => s.period === ch.period).length + 1;
        steps.push({ id: `${ch.period === "morning" ? "am" : "pm"}-d${n}-${ch.blockId.slice(0, 8)}`, blockId: ch.blockId, period: ch.period, addedBy: "doctor" });
      }
    } else {
      steps = steps.filter((s) => !(s.blockId === ch.blockId && s.period === ch.period));
    }
  }
  p.routine = { steps, changedAt: today() };
}

export const clinic = {
  async patients(): Promise<Patient[]> {
    return serial(async () => [...(await load()).patients, ...all<{ data: string }>("SELECT data FROM clinic_patients").map((r) => parse<Patient>(r))]);
  },

  async patient(id: string): Promise<Patient | null> {
    return serial(async () => realPatient(id) ?? (await load()).patients.find((p) => p.id === id) ?? null);
  },

  async consultations(patientId?: string): Promise<Consultation[]> {
    return serial(async () => {
      const list = [...(await load()).consultations, ...all<{ data: string }>("SELECT data FROM clinic_consultations").map((r) => parse<Consultation>(r))];
      return (patientId ? list.filter((c) => c.patientId === patientId) : list).sort((a, b) => b.createdAt.localeCompare(a.createdAt));
    });
  },

  /** Records a consultation and applies its routine changes to the patient's plan (doctor changes bypass the freeze). */
  async addConsultation(patientId: string, input: ConsultationCreate): Promise<Consultation | null> {
    return serial(async () => {
      const c: Consultation = { ...input, id: `c-${randomUUID().slice(0, 13)}`, patientId, createdAt: new Date().toISOString(), acceptedAt: null };
      const real = realPatient(patientId);
      if (real) {
        applyChanges(real, input);
        tx(() => {
          run("UPDATE clinic_patients SET data = ? WHERE id = ?", JSON.stringify(real), patientId);
          run("INSERT INTO clinic_consultations VALUES (?,?,?)", c.id, patientId, JSON.stringify(c));
        });
        return c;
      }
      const data = await load();
      const p = data.patients.find((x) => x.id === patientId);
      if (!p) return null;
      data.consultations.push(c);
      applyChanges(p, input);
      await save(data);
      return c;
    });
  },

  async consultation(id: string): Promise<Consultation | null> {
    return serial(async () => {
      const r = one<{ data: string }>("SELECT data FROM clinic_consultations WHERE id = ?", id);
      return r ? parse<Consultation>(r) : ((await load()).consultations.find((x) => x.id === id) ?? null);
    });
  },

  async markAccepted(consultationId: string): Promise<Consultation | null> {
    return serial(async () => {
      const row = one<{ data: string }>("SELECT data FROM clinic_consultations WHERE id = ?", consultationId);
      if (row) {
        const real = parse<Consultation>(row);
        real.acceptedAt ??= new Date().toISOString();
        run("UPDATE clinic_consultations SET data = ? WHERE id = ?", JSON.stringify(real), consultationId);
        return real;
      }
      const data = await load();
      const c = data.consultations.find((x) => x.id === consultationId);
      if (!c) return null;
      c.acceptedAt ??= new Date().toISOString();
      await save(data);
      return c;
    });
  },

  /** Who opened this person's record, for the person to see. One visit loads several parts, so ten minutes count as one. */
  noteView(patientId: string, viewer: string, now = Date.now()) {
    if (!one("SELECT 1 AS x FROM record_views WHERE patient_id = ? AND viewer = ? AND at > ?", patientId, viewer, now - 600_000))
      run("INSERT INTO record_views VALUES (?,?,?)", patientId, viewer, now);
  },
  views: (patientId: string) => all<{ viewer: string; at: number }>("SELECT viewer, at FROM record_views WHERE patient_id = ? ORDER BY at DESC LIMIT 20", patientId),

  /** Upserts the app user from a consented snapshot. ownerId = the signed-in user; null = a demo persona. */
  async share(req: ShareRequest, ownerId: string | null = null): Promise<Patient> {
    return serial(async () => {
      const data = await load();
      // tied to the account, so nobody can write into another person's record by knowing a share id
      const id = liveId(ownerId ? `${ownerId}|${req.shareId}` : req.shareId);
      const existing = ownerId ? realPatient(id) : data.patients.find((p) => p.id === id);
      const routine: Patient["routine"] = {
        steps: req.routine.steps.map((s) => ({ ...s, addedBy: existing?.routine.steps.find((e) => e.blockId === s.blockId && e.period === s.period)?.addedBy ?? "system" })),
        changedAt: req.routine.changedAt,
      };

      // one raw day per calendar date that has a check-in, a probe reading or a scan
      const byDate = new Map<string, RawDay>();
      const dayOf = (date: string): RawDay => {
        let d = byDate.get(date);
        if (!d) {
          d = { date, checkedIn: false, stepsDone: [], irritation: 0, redFlags: [], note: null };
          byDate.set(date, d);
        }
        return d;
      };
      for (const c of req.checkIns) {
        Object.assign(dayOf(c.date), { checkedIn: true, stepsDone: c.completedStepIds, irritation: c.irritationLevel, redFlags: c.redFlags, note: c.note });
      }
      for (const m of [...req.measurements].sort((a, b) => a.endedAt - b.endedAt)) {
        dayOf(bdDay(m.endedAt)).sensor = { hydration: m.hydrationAU, ph: m.ph, tewl: m.tewl, erythema: m.erythemaIndex, sebum: m.sebumUgCm2, source: m.source };
      }
      for (const s of [...req.scans].sort((a, b) => a.ts - b.ts)) {
        dayOf(bdDay(s.ts)).scan = { acneCount: s.acneCount, rednessIdx: s.rednessIdx, ita: s.ita };
      }
      const patient: Patient = {
        id, displayName: ownerId ? req.profile.displayName : `${req.profile.displayName} (সরাসরি)`, cityId: req.profile.cityId, skinTendency: req.profile.skinTendency,
        mainConcern: req.profile.mainConcern || "Shared from the SkinMap app", synthetic: false, live: true, ...(ownerId ? {} : { demo: true }),
        sharedAt: new Date().toISOString(), routine, days: computeDays(id, routine, [...byDate.values()]),
      };
      if (ownerId) {
        tx(() => {
          run("DELETE FROM record_views WHERE patient_id IN (SELECT id FROM clinic_patients WHERE owner_id = ? AND id <> ?)", ownerId, id);
          run("DELETE FROM clinic_patients WHERE owner_id = ? AND id <> ?", ownerId, id); // one record per person
          run("INSERT INTO clinic_patients VALUES (?,?,?) ON CONFLICT(id) DO UPDATE SET data = excluded.data", id, ownerId, JSON.stringify(patient));
        });
        return patient;
      }
      data.patients = [...data.patients.filter((p) => p.id !== id), patient];
      await save(data);
      return patient;
    });
  },

  /** The user stopped sharing: removes their record and consultations. False = nothing was stored. */
  async unshare(shareId: string, ownerId: string | null = null): Promise<boolean> {
    if (ownerId) return this.forgetOwner(ownerId);
    return serial(async () => {
      const data = await load();
      const id = liveId(shareId);
      if (!data.patients.some((p) => p.id === id)) return false;
      data.patients = data.patients.filter((p) => p.id !== id);
      data.consultations = data.consultations.filter((c) => c.patientId !== id);
      run("DELETE FROM record_views WHERE patient_id = ?", id);
      await save(data);
      return true;
    });
  },

  async forgetOwner(ownerId: string): Promise<boolean> {
    return serial(async () => {
      run("DELETE FROM record_views WHERE patient_id IN (SELECT id FROM clinic_patients WHERE owner_id = ?)", ownerId);
      return run("DELETE FROM clinic_patients WHERE owner_id = ?", ownerId) > 0;
    });
  },

  async isOwner(patientId: string, ownerId: string): Promise<boolean> {
    return !!one("SELECT 1 FROM clinic_patients WHERE id = ? AND owner_id = ?", patientId, ownerId);
  },

  /** Deletes the file; the next read rebuilds the synthetic cohort. */
  async reset(): Promise<void> {
    return serial(() => rm(filePath(), { force: true }));
  },
};
