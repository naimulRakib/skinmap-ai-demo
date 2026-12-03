import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { AiContextSchema, type SensorMeasurement } from "@/contracts";
import type { CheckIn, RoutinePlan } from "@/db/schema";
import { computeSkinSnapshot } from "./skin-snapshot";

const NOW = 1_800_000_000_000;
const seed = (p: string) => JSON.parse(readFileSync(new URL(`../seeds/persona-${p}.json`, import.meta.url), "utf8"));
const irritated: SensorMeasurement = {
  deviceId: "d", source: "sim", zone: "leftCheek", startedAt: NOW - 9000, endedAt: NOW - 1000, samples: 25, skinTempC: 33.6,
  ambientTempC: 26, ambientRH: 50, tewl: 30, hydrationAU: 38, ph: 6.3, sebumUgCm2: 70, erythemaIndex: 22, quality: 0.9,
};
const input = (p: string, measurements: SensorMeasurement[] = []) => {
  const d = seed(p);
  return { checkIns: d.checkIns as CheckIn[], plan: d.routinePlan as RoutinePlan, today: new Date("2026-10-10T00:00:00Z"), now: NOW, profile: null, measurements, vision: null };
};

describe("computeSkinSnapshot", () => {
  it("without probe data the decision matches the persona (A stays green)", () => {
    const s = computeSkinSnapshot(input("a"));
    expect(s.result.state).toBe("GREEN_KEEP");
    // only the check-in's self-report exists: no probe or camera metrics may appear
    expect(s.skin.sources).toEqual(["self_report"]);
    expect(s.skin.hydration).toBeUndefined();
  });
  it("probe data showing barrier stress + redness pushes a green persona to CORAL_REVIEW, even in the freeze window", () => {
    const s = computeSkinSnapshot(input("a", [irritated]));
    expect(s.signals).toMatchObject({ barrierStress: true, sensitivityHigh: true });
    expect(s.result.state).toBe("CORAL_REVIEW");
    expect(s.aiContext.decision?.reasons).toContain("decision.reasons.skinStressCombined");
  });
  it("produces an AI context that satisfies the shared schema", () => {
    expect(AiContextSchema.safeParse(computeSkinSnapshot(input("b", [irritated])).aiContext).success).toBe(true);
  });
  it("does not claim a decision when no routine plan is loaded", () => {
    const s = computeSkinSnapshot({ ...input("a"), plan: null, checkIns: [] });
    expect(s.aiContext.decision).toBeNull();
  });
  it("the sanitised profile concern is capped to 60 chars", () => {
    const base = input("a");
    const s = computeSkinSnapshot({ ...base, profile: { id: "p", skinTendency: "dry", mainConcern: "ক".repeat(200) } as never });
    expect(s.aiContext.profile?.mainConcern).toHaveLength(60);
  });
});
