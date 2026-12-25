import { describe, expect, it } from "vitest";
import { addDays, completionByDay, heatmap, streak, localDay, defaultPeriod } from "./today";
import { personalReasons, todayHeadline } from "./personalize";
import { applyDoctorChanges } from "./doctor";
import type { CheckIn, RoutinePlan } from "@/db/schema";
import type { SkinState } from "@/contracts";

const ci = (date: string, ids: string[]): CheckIn => ({
  id: date, profileId: "p", date: new Date(`${date}T08:00:00`), completedStepIds: ids, irritationLevel: 0,
  redFlags: [], note: null, source: "user-reported", isSynthetic: false,
} as CheckIn);

describe("today helpers", () => {
  it("adds days across month ends", () => {
    expect(addDays("2026-11-30", 1)).toBe("2026-12-01");
    expect(addDays("2026-03-01", -1)).toBe("2026-02-28");
  });
  it("computes completion, merging extra ticks", () => {
    const by = completionByDay([ci("2026-12-01", ["a", "b"])], 4, { "2026-12-01": ["b", "c"], "2026-12-02": ["a"] });
    expect(by["2026-12-01"]).toBe(0.75);
    expect(by["2026-12-02"]).toBe(0.25);
  });
  it("counts streak ending yesterday when today is not done", () => {
    const by = { "2026-12-01": 1, "2026-12-02": 0.5, "2026-12-03": 1, "2026-12-04": 0 };
    expect(streak(by, "2026-12-04")).toBe(3);
    expect(streak({ ...by, "2026-12-04": 1 }, "2026-12-04")).toBe(4);
    expect(streak({ "2026-12-02": 1 }, "2026-12-04")).toBe(0);
  });
  it("builds an oldest-first heatmap with gaps", () => {
    const h = heatmap({ "2026-12-04": 1 }, "2026-12-04", 3);
    expect(h.map((c) => c.date)).toEqual(["2026-12-02", "2026-12-03", "2026-12-04"]);
    expect(h[0].value).toBeNull();
    expect(h[2]).toEqual({ date: "2026-12-04", value: 1, isToday: true });
  });
  it("picks a period by hour and formats local days", () => {
    expect(defaultPeriod(new Date(2026, 0, 1, 9))).toBe("morning");
    expect(defaultPeriod(new Date(2026, 0, 1, 20))).toBe("evening");
    expect(localDay(new Date(2026, 11, 4, 23, 30))).toBe("2026-12-04");
  });
});

const skin = (over: Partial<SkinState>): SkinState => ({ v: 1, ts: 0, sources: ["sensor"], confidence: 0.8, ...over });
const m = (level: "low" | "normal" | "elevated") => ({ value: 50, level, confidence: 0.8, source: "sensor" as const });

describe("personalize", () => {
  it("explains moisturizer when hydration is low", () => {
    expect(personalReasons("hydrate", "moisturizer", skin({ hydration: m("low") }))[0]).toMatch(/আর্দ্রতা কম/);
  });
  it("is empty without a skin state or with low confidence", () => {
    expect(personalReasons("hydrate", "moisturizer", null)).toEqual([]);
    expect(personalReasons("hydrate", "moisturizer", skin({ hydration: { ...m("low"), confidence: 0.1 } }))).toEqual([]);
  });
  it("headline prioritises barrier stress", () => {
    expect(todayHeadline(skin({ barrierStress: m("elevated"), hydration: m("low") }))).toMatch(/ব্যারিয়ার/);
    expect(todayHeadline(skin({ sources: [] }))).toBeNull();
  });
});

describe("applyDoctorChanges", () => {
  const plan: RoutinePlan = {
    id: "r", profileId: "p", createdAt: new Date(0), changedAt: new Date(0), source: "rule-derived", isFrozen: false,
    morningSteps: [{ id: "m1", blockId: "gentle-cleanser", nameBn: "x", whyBn: "y", order: 1, contentSource: "s", contentStatus: "draft_review_planned" }],
    eveningSteps: [{ id: "e1", blockId: "gentle-exfoliant", nameBn: "x", whyBn: "y", order: 1, contentSource: "s", contentStatus: "draft_review_planned" }],
  };
  it("adds, pauses and is idempotent", () => {
    const ch = [
      { action: "add" as const, blockId: "ceramide-moisturizer", period: "evening" as const },
      { action: "pause" as const, blockId: "gentle-exfoliant", period: "evening" as const },
    ];
    const a = applyDoctorChanges(plan, ch, new Date(1));
    expect(a.eveningSteps.map((s) => s.blockId)).toEqual(["ceramide-moisturizer"]);
    expect(a.eveningSteps[0].id.startsWith("doc-")).toBe(true);
    expect(applyDoctorChanges(a, ch)).toBe(a);
  });
  it("ignores unknown blocks", () => {
    expect(applyDoctorChanges(plan, [{ action: "add", blockId: "nope", period: "morning" }])).toBe(plan);
  });
});
