import { describe, expect, it } from "vitest";
import type { VisionResult } from "@/contracts";
import { buildDecisionContext } from "@/core/decision/context";
import { decide } from "@/core/decision/engine";
import { planFromProfile } from "@/core/routine/builder";
import type { CheckIn, Concern, Profile } from "@/db/schema";
import { profileFromDraft } from "@/lib/profile-options";
import { scanEvidence } from "./evidence";

const NOW = Date.UTC(2026, 11, 25, 12), H = 3_600_000;
const scan = (hoursAgo: number, acne: number, o: { red?: number; light?: number; yaw?: number; ok?: boolean; mode?: "live" | "cached" } = {}): VisionResult => ({
  v: 1, ts: NOW - hoursAgo * H, quality: { blur: 200, brightness: o.light ?? 120, yaw: o.yaw ?? 0, pitch: 0, ok: o.ok ?? true, reasons: [] }, ita: 30, toneGroup: { fitzpatrick: 4, monk: 6 },
  regions: [{ name: "nose", rednessIdx: o.red ?? 10, spotCount: 0, spotAreaPct: 0, shineIdx: 0.1, textureIdx: 1, confidence: 0.9 }], faceAcne: { count: acne, lesions: [] }, mode: o.mode ?? "live",
});

describe("scan evidence", () => {
  it("needs two good scans of its own on different days in the same light and angle", () => {
    expect(scanEvidence([], NOW)).toEqual({ scanCount14d: 0, scanComparable: false, visualTrend: 0 });
    for (const other of [scan(5, 20), scan(48, 20, { light: 190 }), scan(48, 20, { yaw: 20 }), scan(48, 20, { ok: false }), scan(48, 20, { mode: "cached" }), scan(24 * 20, 20)]) {
      expect(scanEvidence([scan(1, 5), other], NOW)).toMatchObject({ scanComparable: false, visualTrend: 0 });
    }
  });
  it("reads better, worse and no real change", () => {
    const t = (now: VisionResult, before: VisionResult) => scanEvidence([now, before], NOW).visualTrend;
    expect(t(scan(1, 5), scan(72, 12))).toBe(1);
    expect(t(scan(1, 12), scan(72, 5))).toBe(-1);
    expect(t(scan(1, 21), scan(72, 18))).toBe(0); // within the scan-to-scan noise
    expect(t(scan(1, 5, { red: 15 }), scan(72, 12))).toBe(-1); // less acne but clearly redder
  });
  it("drives the decision: unknown without scans, no 'keep going' while the skin gets worse", () => {
    const today = new Date(NOW);
    const plan = planFromProfile({ id: "a", skinTendency: "oily", concern: "acne", createdAt: new Date(0) });
    const ids = [...plan.morningSteps, ...plan.eveningSteps].map((s) => s.id);
    const checkIns = Array.from({ length: 7 }, (_, i) => ({ date: new Date(NOW - i * 24 * H), completedStepIds: ids, irritationLevel: 0, redFlags: [] }) as unknown as CheckIn);
    const run = (r: VisionResult[]) => decide(buildDecisionContext({ checkIns, plan, today, ...scanEvidence(r, NOW) }));
    expect(run([]).state).toBe("AMBER_UNCERTAIN");
    expect(run([]).inputsUsed.find((i) => i.field === "visualTrend")!.value).toBe("unknown");
    expect(run([scan(1, 5), scan(72, 12)]).state).toBe("GREEN_KEEP");
    expect(run([scan(1, 12), scan(72, 5)]).reasons).toEqual(["decision.reasons.visualWorse"]);
  });
});

describe("a person's own routine", () => {
  const blocks = (concern: Concern, skinTendency: Profile["skinTendency"], gentleOnly = false) => {
    const p = planFromProfile({ id: "a", concern, skinTendency, gentleOnly, createdAt: new Date(0) });
    return [p.morningSteps, p.eveningSteps].map((l) => l.map((s) => s.blockId));
  };
  it("fits skin and goal, with at most one active ingredient and always sunscreen", () => {
    expect(blocks("acne", "oily")).toEqual([["gentle-cleanser", "gel-moisturizer", "sunscreen"], ["gentle-cleanser", "salicylic-acid-2-percent", "moisturizer"]]);
    expect(blocks("dryness", "dry")).toEqual([["gentle-cleanser", "sunscreen"], ["gentle-cleanser", "ceramide-moisturizer"]]);
    expect(blocks("dark_spots", "normal")[1]).toContain("azelaic-acid-10");
  });
  it("has no active ingredient for anyone who should ask a doctor first", () => {
    for (const c of ["acne", "dark_spots", "oil"] as const) expect(blocks(c, "oily", true).flat().join()).not.toMatch(/acid|niacinamide|exfoliant/);
  });
  it("restarts only when an answer that decides it changes", () => {
    const d = { displayName: "রিনা", concern: "acne" as const, gentleOnly: false, skinTendency: "oily" as const, sunscreenHabit: "daily" as const, cityId: "dhaka", currentProducts: [] };
    const a = profileFromDraft(d, null, new Date(1000)), b = profileFromDraft({ ...d, cityId: "sylhet" }, a, new Date(2000)), c = profileFromDraft({ ...d, gentleOnly: true }, b, new Date(3000));
    expect([b.id, b.routineChangedAt]).toEqual([a.id, a.routineChangedAt]);
    expect(Date.parse(c.routineChangedAt!)).toBe(3000);
  });
});
