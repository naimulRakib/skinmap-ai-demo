import { existsSync } from "node:fs";
import { mkdtemp, readdir, rm } from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { afterAll, beforeAll, expect, it } from "vitest";
import type { ContributionMeta, LabelInput } from "@/contracts";
import { createUser, demoUser, startSession } from "@/server/account/session";
import { GET as list, POST as contribute } from "@/app/api/labeling/samples/route";
import { DELETE as withdraw } from "@/app/api/labeling/samples/[id]/route";
import { GET as image } from "@/app/api/labeling/samples/[id]/image/route";
import { POST as label } from "@/app/api/labeling/samples/[id]/labels/route";
import { labeling, splitOf } from "./store";

let dir: string;
beforeAll(async () => {
  dir = await mkdtemp(path.join(os.tmpdir(), "dataset-"));
  process.env.SKINMAP_DATASET_DIR = dir;
});
afterAll(async () => {
  delete process.env.SKINMAP_DATASET_DIR;
  await rm(dir, { recursive: true, force: true });
});

const meta: ContributionMeta = { consentVersion: "training-v1", isAdult: true, agreed: true, contributorId: "abcd-1234", division: "sylhet", ageBand: "18-24", faceHeight: 0.7, aiLesions: [] };
const send = (m: object, headers: Record<string, string> = { "sec-fetch-site": "same-origin" }, first = 0xff) => {
  const f = new FormData();
  f.set("image", new File([new Uint8Array([first, 0xd8, 1, 2])], "a.jpg"));
  f.set("meta", JSON.stringify(m));
  return contribute(new Request("http://x/api/labeling/samples", { method: "POST", body: f, headers }));
};
const signIn = async (name: string, role: "expert" | "doctor" = "expert") => {
  const u = createUser({ login: `${name}-${role}`, name, passHash: "none", role, status: "active" })!;
  return { id: u.id, cookie: startSession(u).split(";")[0] };
};
const as = (cookie: string, init: RequestInit = {}) => new Request("http://x", { ...init, headers: { cookie, "sec-fetch-site": "same-origin" } });
const p = (id: string) => ({ params: Promise.resolve({ id }) });
const lab: LabelInput = { usable: true, severity: 1, fitzpatrick: 5, note: "", lesions: [{ x: 0.4, y: 0.4, r: 0.02, cls: "papule" }, { x: 0.7, y: 0.5, r: 0.02, cls: "pih" }] };
const put = (id: string, cookie: string, l: object) => label(as(cookie, { method: "POST", body: JSON.stringify(l) }), p(id));

it("contribution needs adult + explicit consent, a real JPEG and the app itself", async () => {
  expect((await send({ ...meta, isAdult: false })).status).toBe(400);
  expect((await send({ ...meta, agreed: false })).status).toBe(400);
  expect((await send(meta, undefined, 0x3c)).status).toBe(400);
  expect((await send(meta, {})).status).toBe(401);
  expect(existsSync(path.join(dir, "images"))).toBe(false);
});

it("faces are only served to a signed-in expert; forged cookies fail", async () => {
  expect((await list(as((await signIn("Dr A", "doctor")).cookie))).status).toBe(401); // a doctor is not a labelling expert
  const { cookie } = await signIn("ডা. রহিমা");
  expect((await list(as(""))).status).toBe(401);
  expect((await list(as(cookie.replace(/.$/, (c: string) => (c === "A" ? "B" : "A"))))).status).toBe(401);
  expect((await image(as(""), p("demo-1"))).status).toBe(401);
  expect((await image(as(cookie), p("demo-1"))).status).toBe(200);
  expect((await image(as(cookie), p("../index"))).status).toBe(404);
  const body = await (await list(as(cookie))).json();
  expect(body.expert).toBe("ডা. রহিমা");
  expect(body.samples.every((s: { synthetic: boolean }) => s.synthetic)).toBe(true);
});

it("two blind labels -> consensus export; demo faces stay out; withdrawal deletes everything", async () => {
  const { id, withdrawToken } = await (await send(meta)).json();
  const a = (await signIn("expert a")).cookie, b = (await signIn("expert b")).cookie;
  expect(await (await put(id, a, lab)).json()).toEqual({ status: "needs_second" });
  const seenByB = JSON.stringify((await (await list(as(b))).json()).samples.find((s: { id: string }) => s.id === id));
  expect(seenByB).toContain('"myLabel":null');
  expect(seenByB).not.toContain("expert a");
  expect(seenByB).not.toContain(meta.contributorId);
  expect(await (await put(id, a, lab)).json()).toEqual({ status: "needs_second" }); // same expert twice is still one opinion
  expect(await (await put(id, b, lab)).json()).toEqual({ status: "ready" });
  for (const c of [a, b]) await put("demo-1", c, lab);
  expect((await put(id, a, { ...lab, severity: 9 })).status).toBe(400);

  const { stats } = await labeling.list("nobody");
  expect(stats.readyPeople).toEqual({ train: 0, val: 0, test: 0, [splitOf(meta.contributorId)]: 1, byTone: [0, 0, 0, 0, 1, 0] });

  const out = await labeling.export();
  expect(out.images.length).toBe(1);
  expect(JSON.stringify(out)).not.toContain(meta.contributorId);
  expect(out.images[0]).toMatchObject({ file: `${id}.jpg`, split: splitOf(meta.contributorId), fitzpatrick: 5, experts: 2 });
  expect(out.images[0].acne.length).toBe(1);
  expect(out.images[0].pigment.length).toBe(1);

  const del = (t: string) => withdraw(new Request("http://x", { method: "DELETE", headers: { "x-withdraw-token": t } }), p(id));
  expect((await del("nope")).status).toBe(404);
  expect((await del(withdrawToken)).status).toBe(204);
  expect(await readdir(path.join(dir, "images"))).toEqual([]);
  expect(existsSync(path.join(dir, "export.json"))).toBe(false);
  expect((await labeling.export()).images).toEqual([]);
});

it("splits by person, roughly 70/10/20", () => {
  const n = { train: 0, val: 0, test: 0 };
  for (let i = 0; i < 2000; i++) n[splitOf(`person-${i}`)]++;
  expect(n.train / 2000).toBeGreaterThan(0.65);
  expect(n.val).toBeGreaterThan(130);
  expect(n.test).toBeGreaterThan(330);
});

it("the demo expert sees and labels drawn samples only", async () => {
  const id = (await (await send(meta)).json()).id as string;
  const cookie = startSession(demoUser("expert")).split(";")[0];
  const body = await (await list(as(cookie))).json();
  expect(body.samples.length).toBeGreaterThan(0);
  expect(body.samples.every((s: { synthetic: boolean }) => s.synthetic)).toBe(true);
  expect((await image(as(cookie), p(id))).status).toBe(404);
  expect((await put(id, cookie, lab)).status).toBe(404);
});
