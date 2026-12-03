import { describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";
import { decide } from "./engine";
import { buildDecisionContext } from "./context";
import type { DecisionContext } from "./types";
import type { CheckIn, RoutinePlan } from "@/db/schema";

const base: DecisionContext = {
  adherence7d: 100, irritationMax7d: 0, irritationReports7d: 0, redFlags: [], scanComparable: true,
  scanCount14d: 2, checkinCount7d: 7, visualTrend: 0, daysSinceRoutineChange: 30,
};
const sig = (o: Partial<{ barrierStress: boolean; sensitivityHigh: boolean }>) => ({ barrierStress: false, sensitivityHigh: false, confidence: 0.8, ...o });

describe("probe/camera rules", () => {
  it("is unchanged when there are no skin signals", () => {
    expect(decide(base).state).toBe("GREEN_KEEP");
    expect(decide({ ...base, skin: sig({}) }).state).toBe("GREEN_KEEP");
  });
  it("barrier stress -> AMBER_STABLE with simplify", () => {
    const r = decide({ ...base, skin: sig({ barrierStress: true }) });
    expect(r.state).toBe("AMBER_STABLE");
    expect(r.reasons).toEqual(["decision.reasons.barrierStress"]);
    expect(r.routineChange).toBe("simplify");
  });
  it("the routine freeze still applies to the barrier rule inside 14 days", () => {
    expect(decide({ ...base, daysSinceRoutineChange: 3, skin: sig({ barrierStress: true }) }).routineChange).toBe("none");
  });
  it("sensor redness alone -> AMBER_STABLE, pause new products", () => {
    const r = decide({ ...base, skin: sig({ sensitivityHigh: true }) });
    expect(r.state).toBe("AMBER_STABLE");
    expect(r.allowedActions).toContain("pause_new_products");
  });
  it("barrier stress + redness together -> CORAL_REVIEW even inside the freeze window", () => {
    const r = decide({ ...base, daysSinceRoutineChange: 2, skin: sig({ barrierStress: true, sensitivityHigh: true }) });
    expect(r.state).toBe("CORAL_REVIEW");
    expect(r.routineChange).toBe("simplify");
    expect(r.allowedActions).toContain("seek_dermatologist");
  });
  it("red flags still win over everything", () => {
    expect(decide({ ...base, redFlags: ["swelling"], skin: sig({}) }).state).toBe("CORAL_REFER");
  });
  it("probe signals are tagged as device-measured provenance", () => {
    const r = decide({ ...base, skin: sig({ barrierStress: true }) });
    expect(r.inputsUsed.filter((i) => i.source === "device-measured").map((i) => i.field)).toEqual(["barrierStress", "sensitivityHigh"]);
  });
});

describe("buildDecisionContext + the three demo personas", () => {
  const load = (p: string) => JSON.parse(readFileSync(new URL(`../../seeds/persona-${p}.json`, import.meta.url), "utf8"));
  const run = (p: string) => {
    const d = load(p);
    const today = new Date("2026-10-10T00:00:00Z");
    const ctx = buildDecisionContext({ checkIns: d.checkIns as CheckIn[], plan: d.routinePlan as RoutinePlan, today });
    return { ctx, result: decide(ctx) };
  };
  it("adherence is a percent, not a 0..1 fraction", () => {
    const { ctx } = run("a");
    expect(ctx.adherence7d).toBeGreaterThan(1);
    expect(ctx.adherence7d).toBeLessThanOrEqual(100);
  });
  it("persona A -> GREEN_KEEP, B -> AMBER_UNCERTAIN, C -> CORAL_REVIEW", () => {
    expect(run("a").result.state).toBe("GREEN_KEEP");
    expect(run("b").result.state).toBe("AMBER_UNCERTAIN");
    expect(run("c").result.state).toBe("CORAL_REVIEW");
  });
});
