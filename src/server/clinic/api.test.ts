import { fakeGemini } from "@/server/ai/fake-gemini";
import { mkdtemp, rm } from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import { DoctorBriefSchema } from "@/contracts";
import { createDoctorAi, templateBrief } from "@/server/ai/doctor";
import { buildCohort } from "./cohort";
import { summarize } from "./stats";
import { GET as listPatients } from "@/app/api/v1/patients/route";
import { GET as getPatient } from "@/app/api/v1/patients/[id]/route";
import { GET as getTimeline } from "@/app/api/v1/patients/[id]/timeline/route";
import { GET as listConsults, POST as addConsult } from "@/app/api/v1/patients/[id]/consultations/route";
import { GET as getAdvice } from "@/app/api/v1/patients/[id]/advice/route";
import { POST as aiBrief } from "@/app/api/v1/patients/[id]/ai-brief/route";
import { POST as accept } from "@/app/api/v1/consultations/[cid]/accept/route";
import { GET as getStats } from "@/app/api/v1/stats/route";
import { POST as share } from "@/app/api/v1/share/route";
import { GET as openapi } from "@/app/api/v1/openapi.json/route";

const KEY = { "x-api-key": "demo-clinic-key" };
const get = (url: string, headers: Record<string, string> = KEY) => new Request(`http://x${url}`, { headers });
const post = (url: string, body: unknown, headers: Record<string, string> = KEY) =>
  new Request(`http://x${url}`, { method: "POST", headers: { ...headers, "content-type": "application/json" }, body: JSON.stringify(body) });
const ctx = (id: string) => ({ params: Promise.resolve({ id }) });

let dir: string;
beforeAll(async () => {
  dir = await mkdtemp(path.join(os.tmpdir(), "clinic-api-"));
  process.env.CLINIC_DATA_DIR = dir;
  delete process.env.GEMINI_API_KEY;
  delete process.env.GOOGLE_API_KEY;
});
afterAll(async () => {
  delete process.env.CLINIC_DATA_DIR;
  await rm(dir, { recursive: true, force: true });
});

describe("auth", () => {
  it("needs the key: coming from the same site is not a sign-in", async () => {
    expect((await getStats(get("/api/v1/stats", {}))).status).toBe(401);
    expect((await getStats(get("/api/v1/stats", { "x-api-key": "wrong" }))).status).toBe(401);
    expect((await getStats(get("/api/v1/stats"))).status).toBe(200);
    expect((await getStats(get("/api/v1/stats", { "sec-fetch-site": "same-origin" }))).status).toBe(401);
    expect((await getStats(get("/api/v1/stats", { "sec-fetch-site": "cross-site" }))).status).toBe(401);
  });
});

describe("read endpoints", () => {
  it("lists patients in triage order, with filters", async () => {
    const body = await (await listPatients(get("/api/v1/patients"))).json();
    expect(body.count).toBe(8);
    expect(body.patients[0].status).toBe("CORAL_REFER");
    expect(body.disclaimer).toMatch(/synthetic/);
    const coral = await (await listPatients(get("/api/v1/patients?status=CORAL_REVIEW"))).json();
    expect(coral.patients.every((p: { status: string }) => p.status === "CORAL_REVIEW")).toBe(true);
    expect((await listPatients(get("/api/v1/patients?status=NOPE"))).status).toBe(400);
  });
  it("returns a patient, their timeline, and 404s for unknown ids", async () => {
    const p = await (await getPatient(get("/api/v1/patients/p-nusrat"), ctx("p-nusrat"))).json();
    expect(p.patient.displayName).toBe("নুসরাত জা.");
    expect(p.routine.steps.some((s: { nameEn: string }) => s.nameEn.includes("exfoliant"))).toBe(true);
    const t = await (await getTimeline(get("/api/v1/patients/p-nusrat/timeline?days=14"), ctx("p-nusrat"))).json();
    expect(t.days).toHaveLength(14);
    expect(t.days[0]).toHaveProperty("symptomIndex");
    expect((await getTimeline(get("/api/v1/patients/p-nusrat/timeline?days=500"), ctx("p-nusrat"))).status).toBe(400);
    expect((await getPatient(get("/api/v1/patients/nope"), ctx("nope"))).status).toBe(404);
  });
  it("serves cohort stats and a valid OpenAPI document", async () => {
    const s = await (await getStats(get("/api/v1/stats"))).json();
    expect(s.stats.patients).toBe(8);
    const doc = await (await openapi()).json();
    expect(doc.openapi).toBe("3.1.0");
    expect(Object.keys(doc.paths)).toContain("/api/v1/patients/{id}/ai-brief");
    expect(doc.components.schemas.DoctorBrief.properties).toHaveProperty("routineSuggestions");
  });
});

describe("consultation loop", () => {
  it("validates, records, applies routine changes, shows up as advice, and can be accepted", async () => {
    expect((await addConsult(post("/api/v1/patients/p-nusrat/consultations", { doctor: "" }), ctx("p-nusrat"))).status).toBe(400);
    const bad = await addConsult(post("/api/v1/patients/p-nusrat/consultations", { doctor: "Dr. A", assessment: "a", plan: "p", routineChanges: [{ action: "add", blockId: "magic-cream", period: "evening" }], followUpDays: 7, aiAssisted: false }), ctx("p-nusrat"));
    expect(bad.status).toBe(400);
    const res = await addConsult(post("/api/v1/patients/p-nusrat/consultations", {
      doctor: "Dr. Rahman", assessment: "Over-exfoliation", plan: "Pause exfoliant, add ceramide, review in 7 days",
      messageToPatient: "এক্সফোলিয়েন্ট আপাতত বন্ধ রাখুন।",
      routineChanges: [{ action: "pause", blockId: "gentle-exfoliant", period: "evening" }, { action: "add", blockId: "ceramide-moisturizer", period: "evening" }],
      followUpDays: 7, aiAssisted: true,
    }), ctx("p-nusrat"));
    expect(res.status).toBe(201);
    const { consultation } = await res.json();
    const list = await (await listConsults(get("/api/v1/patients/p-nusrat/consultations"), ctx("p-nusrat"))).json();
    expect(list.consultations[0].id).toBe(consultation.id);
    const advice = await (await getAdvice(get("/api/v1/patients/p-nusrat/advice"), ctx("p-nusrat"))).json();
    expect(advice.consultation.routineChanges[1].nameBn).toBe("সেরামাইড ময়েশ্চারাইজার");
    expect(advice.routine.steps.some((s: { blockId: string }) => s.blockId === "gentle-exfoliant")).toBe(false);
    const acc = await accept(post(`/api/v1/consultations/${consultation.id}/accept`, {}), { params: Promise.resolve({ cid: consultation.id }) });
    expect((await acc.json()).consultation.acceptedAt).not.toBeNull();
  });
});

describe("share + AI brief", () => {
  it("accepts a consented snapshot and rejects malformed ones", async () => {
    expect((await share(post("/api/v1/share", { shareId: "x" }))).status).toBe(400);
    const res = await share(post("/api/v1/share", {
      shareId: "device-1234567890",
      profile: { displayName: "ডেমো", skinTendency: "oily", mainConcern: "ব্রণ", cityId: "dhaka" },
      routine: { steps: [{ id: "am-1", blockId: "gentle-cleanser", period: "morning" }], changedAt: "2026-11-20" },
      checkIns: [{ date: "2026-12-04", completedStepIds: ["am-1"], irritationLevel: 0, redFlags: [], note: null }],
      measurements: [], scans: [],
    }));
    expect(res.status).toBe(201);
    const { patientId } = await res.json();
    const live = await (await listPatients(get("/api/v1/patients?live=true"))).json();
    expect(live.patients.map((p: { id: string }) => p.id)).toEqual([patientId]);
  });
  it("AI brief falls back to the rule-based brief without credentials", async () => {
    const res = await aiBrief(post("/api/v1/patients/p-nusrat/ai-brief", {}), ctx("p-nusrat"));
    const { brief } = await res.json();
    expect(brief.source).toBe("rules");
    expect(brief.fallbackReason).toBe("no_key");
    expect(DoctorBriefSchema.safeParse(brief).success).toBe(true);
  });
});

describe("doctor AI", () => {
  const cohort = buildCohort("2026-12-05");
  const nusrat = cohort.find((p) => p.id === "p-nusrat")!;
  const imran = cohort.find((p) => p.id === "p-imran")!;
  const s = (p: typeof nusrat) => summarize(p, []);
  const good = { summary: "Barrier damage", trendFindings: [{ finding: "pH rose", evidence: "5.1 -> 6.2" }], concerns: ["TEWL high"], suggestedQuestions: ["Exfoliant use?"], routineSuggestions: [{ action: "pause", blockId: "gentle-exfoliant", period: "evening", rationale: "barrier" }, { action: "add", blockId: "unicorn-serum", period: "evening", rationale: "invented" }], referralNeeded: false, confidence: "medium" };

  it("rule-based brief finds the story in the data", () => {
    const b = templateBrief(nusrat, s(nusrat));
    expect(b.trendFindings.some((f) => /pH/.test(f.finding))).toBe(true);
    expect(b.concerns.some((c) => /TEWL|পিএইচ/.test(c))).toBe(true);
    expect(b.routineSuggestions).toContainEqual(expect.objectContaining({ action: "pause", blockId: "gentle-exfoliant" }));
    expect(b.routineSuggestions).toContainEqual(expect.objectContaining({ action: "add", blockId: "ceramide-moisturizer" }));
    const r = templateBrief(imran, s(imran));
    expect(r.referralNeeded).toBe(true);
    expect(r.concerns[0]).toMatch(/বিপদের লক্ষণ/);
  });
  it("asks Gemini for structured output without the patient's name, and drops invented blocks", async () => {
    const { client, sent } = fakeGemini(() => JSON.stringify(good));
    const b = await createDoctorAi({ client }).brief(nusrat, s(nusrat));
    expect(b.source).toBe("gemini");
    expect(b.routineSuggestions.map((r) => r.blockId)).toEqual(["gentle-exfoliant"]);
    expect(sent[0]).toMatchObject({ store: false, response_format: { mime_type: "application/json" }, generation_config: { thinking_level: "medium" } });
    expect(JSON.stringify(sent[0].input)).toContain("pH");
    expect(JSON.stringify(sent[0])).not.toContain(nusrat.displayName);
  });
  it("falls back on an empty answer, invalid JSON, schema mismatch and network errors", async () => {
    const cases: [Parameters<typeof fakeGemini>[0], string][] = [
      [() => "", "refusal"], [() => "not json", "error"], [() => JSON.stringify({ summary: 1 }), "error"], [() => { throw new TypeError("down"); }, "offline"],
    ];
    for (const [impl, reason] of cases) {
      const b = await createDoctorAi({ client: fakeGemini(impl).client }).brief(nusrat, s(nusrat));
      expect(b.source).toBe("rules");
      expect(b.fallbackReason).toBe(reason);
    }
  });
});
