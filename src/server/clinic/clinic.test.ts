import { mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { CohortStatsSchema, PatientSchema, PatientSummarySchema, type DailyRecord, type ShareRequest } from "@/contracts";
import { buildCohort } from "./cohort";
import { cohortStats, summarize, symptomIndex, triageOrder, trendOf } from "./stats";
import { clinic } from "./store";

const TODAY = "2026-12-05";
const cohort = buildCohort(TODAY);
const byId = Object.fromEntries(cohort.map((p) => [p.id, p]));
const last = (id: string) => byId[id].days.at(-1)!;

describe("synthetic cohort", () => {
  it("is deterministic for a given day and valid against the contract", () => {
    expect(buildCohort(TODAY)).toEqual(cohort);
    for (const p of cohort) expect(PatientSchema.safeParse(p).success).toBe(true);
    expect(cohort.every((p) => p.synthetic && !p.live)).toBe(true);
  });
  it("covers 30 days ending today (the new patient has 4)", () => {
    expect(byId["p-rahim"].days).toHaveLength(30);
    expect(last("p-rahim").date).toBe(TODAY);
    expect(byId["p-arif"].days).toHaveLength(4);
  });
  it("each clinical story ends in the status the real decision engine gives it", () => {
    expect(last("p-imran").decisionState).toBe("CORAL_REFER");             // swelling after a new product
    expect(last("p-nusrat").decisionState).toMatch(/^CORAL_REVIEW$/);      // exfoliant -> barrier damage + irritation
    expect(last("p-tanvir").decisionState).toBe("AMBER_CONSISTENCY");      // not following the routine
    expect(last("p-arif").decisionState).toBe("AMBER_UNCERTAIN");          // not enough data yet
    expect(last("p-sadia").decisionState).toBe("GREEN_KEEP");
  });
  it("trends match the stories", () => {
    expect(trendOf(byId["p-rahim"].days)).toBe("improving");
    expect(trendOf(byId["p-nusrat"].days)).toBe("worsening");
    expect(trendOf(byId["p-sadia"].days)).toBe("stable");
    expect(trendOf(byId["p-arif"].days)).toBe("unknown");
  });
});

describe("stats", () => {
  const day = (o: Partial<DailyRecord>): DailyRecord => ({
    date: "2026-12-01", stepsPlanned: 4, stepsDone: [], adherencePct: 0, checkedIn: true, irritation: 0, redFlags: [], note: null,
    decisionState: "GREEN_KEEP", decisionReasons: [], ...o,
  });
  it("symptom index combines what was measured and is null when nothing was", () => {
    expect(symptomIndex(day({ checkedIn: false }))).toBeNull();
    expect(symptomIndex(day({ irritation: 2 }))).toBe(30);
    expect(symptomIndex(day({ irritation: 0, sensor: { tewl: 20, ph: 6, erythema: 14, source: "ble" }, scan: { acneCount: 10, rednessIdx: 1, ita: 1 } }))).toBe(20 + 20 + 6 + 12);
  });
  it("summaries validate, flag who needs review, and triage urgent patients first", () => {
    const sums = cohort.map((p) => summarize(p, []));
    for (const s of sums) expect(PatientSummarySchema.safeParse(s).success).toBe(true);
    const imran = sums.find((s) => s.id === "p-imran")!;
    expect(imran.redFlags7d).toBeGreaterThan(0);
    expect(imran.needsReview).toBe(true);
    expect(sums.find((s) => s.id === "p-sadia")!.needsReview).toBe(false);
    expect([...sums].sort(triageOrder)[0].id).toBe("p-imran");
    expect(imran.spark).toHaveLength(14);
  });
  it("a recent consultation clears the review flag", () => {
    const s = summarize(byId["p-imran"], [{ id: "c1", patientId: "p-imran", createdAt: `${TODAY}T10:00:00Z`, acceptedAt: null, doctor: "Dr. A", assessment: "x", plan: "y", routineChanges: [], followUpDays: 3, aiAssisted: false }]);
    expect(s.needsReview).toBe(false);
    expect(s.consultations).toBe(1);
  });
  it("cohort stats are consistent", () => {
    const st = cohortStats(cohort, []);
    expect(CohortStatsSchema.safeParse(st).success).toBe(true);
    expect(Object.values(st.statusCounts).reduce((a, b) => a + b, 0)).toBe(cohort.length);
    expect(Object.values(st.trendCounts).reduce((a, b) => a + b, 0)).toBe(cohort.length);
    expect(st.adherenceSeries).toHaveLength(30);
    expect(st.acneChangeMean).not.toBeNull();
    expect(st.acneChangeMean!).toBeLessThan(0);   // the acne patient improves more than anyone worsens
  });
});

describe("clinic store (JSON file)", () => {
  let dir: string;
  beforeEach(async () => {
    dir = await mkdtemp(path.join(os.tmpdir(), "clinic-"));
    process.env.CLINIC_DATA_DIR = dir;
  });
  afterEach(async () => {
    delete process.env.CLINIC_DATA_DIR;
    await rm(dir, { recursive: true, force: true });
  });

  it("creates the synthetic cohort on first read and persists it", async () => {
    expect((await clinic.patients()).length).toBe(8);
    const onDisk = JSON.parse(await readFile(path.join(dir, "clinic.json"), "utf8"));
    expect(onDisk.patients).toHaveLength(8);
  });

  it("a consultation is stored and its routine changes are applied to the plan", async () => {
    const c = await clinic.addConsultation("p-nusrat", {
      doctor: "Dr. Rahman", assessment: "Barrier damage from over-exfoliation", plan: "Stop exfoliant, add ceramide",
      routineChanges: [{ action: "pause", blockId: "gentle-exfoliant", period: "evening" }, { action: "add", blockId: "ceramide-moisturizer", period: "evening" }],
      followUpDays: 7, aiAssisted: true,
    });
    expect(c?.id).toMatch(/^c-/);
    const p = (await clinic.patient("p-nusrat"))!;
    expect(p.routine.steps.some((s) => s.blockId === "gentle-exfoliant")).toBe(false);
    expect(p.routine.steps.find((s) => s.blockId === "ceramide-moisturizer")?.addedBy).toBe("doctor");
    expect(await clinic.consultations("p-nusrat")).toHaveLength(1);
    expect(await clinic.addConsultation("nope", { doctor: "x", assessment: "x", plan: "x", routineChanges: [], followUpDays: 1, aiAssisted: false })).toBeNull();
    expect((await clinic.markAccepted(c!.id))?.acceptedAt).not.toBeNull();
  });

  it("sharing creates a live patient and re-sharing updates it instead of duplicating", async () => {
    const req: ShareRequest = {
      shareId: "device-abcdef123",
      profile: { displayName: "ডেমো", skinTendency: "combination", mainConcern: "ব্রণ", cityId: "dhaka" },
      routine: { steps: [{ id: "am-1", blockId: "gentle-cleanser", period: "morning" }, { id: "pm-1", blockId: "moisturizer", period: "evening" }], changedAt: "2026-11-20" },
      checkIns: [{ date: "2026-12-04", completedStepIds: ["am-1"], irritationLevel: 1, redFlags: [], note: null }],
      measurements: [{ endedAt: Date.parse("2026-12-04T09:00:00Z"), source: "sim", hydrationAU: 38, ph: 6.3, tewl: 28, erythemaIndex: 20 }],
      scans: [{ ts: Date.parse("2026-12-04T09:05:00Z"), acneCount: 12, rednessIdx: 18, ita: 30 }],
    };
    const p = await clinic.share(req);
    expect(p.live).toBe(true);
    expect(p.days).toHaveLength(1);
    expect(p.days[0].sensor?.ph).toBe(6.3);
    expect(p.days[0].scan?.acneCount).toBe(12);
    await clinic.share({ ...req, checkIns: [...req.checkIns, { date: "2026-12-05", completedStepIds: ["am-1", "pm-1"], irritationLevel: 0, redFlags: [], note: null }] });
    const live = (await clinic.patients()).filter((x) => x.live);
    expect(live).toHaveLength(1);
    expect(live[0].days).toHaveLength(2);
  });

  it("people with similar share ids stay separate, and stopping the share deletes record and consultations", async () => {
    const req = (shareId: string): ShareRequest => ({
      shareId, profile: { displayName: "ডেমো", skinTendency: "dry", mainConcern: "", cityId: "dhaka" },
      routine: { steps: [], changedAt: "2026-11-20" }, checkIns: [], scans: [],
      // 02:30 in Dhaka on 5 December is still 4 December in UTC
      measurements: [{ endedAt: Date.parse("2026-12-04T20:30:00Z"), source: "sim", hydrationAU: 38 }],
    });
    const a = await clinic.share(req("persona-a-1234aaaa")), b = await clinic.share(req("persona-a-1234bbbb"));
    expect(a.id).not.toBe(b.id);
    expect(a.days[0].date).toBe("2026-12-05");
    await clinic.addConsultation(a.id, { doctor: "x", assessment: "x", plan: "x", routineChanges: [], followUpDays: 1, aiAssisted: false });
    expect(await clinic.unshare("persona-a-1234aaaa")).toBe(true);
    expect(await clinic.unshare("persona-a-1234aaaa")).toBe(false);
    expect(await clinic.patient(a.id)).toBeNull();
    expect(await clinic.consultations(a.id)).toHaveLength(0);
    expect(await clinic.patient(b.id)).not.toBeNull();
    await clinic.unshare("persona-a-1234bbbb");
  });

  it("a new day rebuilds the synthetic cohort but keeps live patients and consultations", async () => {
    await clinic.patients();
    const file = path.join(dir, "clinic.json");
    const data = JSON.parse(await readFile(file, "utf8"));
    data.generatedFor = "2020-01-01";
    data.patients.push({ ...data.patients[0], id: "live-x", live: true, synthetic: false });
    data.consultations.push({ id: "c-old", patientId: "p-rahim", createdAt: "2020-01-01T00:00:00Z", acceptedAt: null, doctor: "d", assessment: "a", plan: "p", routineChanges: [], followUpDays: 3, aiAssisted: false });
    await writeFile(file, JSON.stringify(data));
    const ps = await clinic.patients();
    expect(ps.filter((p) => p.synthetic)).toHaveLength(8);
    expect(ps.some((p) => p.id === "live-x")).toBe(true);
    expect(await clinic.consultations()).toHaveLength(1);
  });

  it("survives a corrupt file and can be reset", async () => {
    await writeFile(path.join(dir, "clinic.json"), "{not json");
    expect((await clinic.patients()).length).toBe(8);
    await clinic.addConsultation("p-rahim", { doctor: "d", assessment: "a", plan: "p", routineChanges: [], followUpDays: 3, aiAssisted: false });
    await clinic.reset();
    expect(await clinic.consultations()).toHaveLength(0);
  });
});
