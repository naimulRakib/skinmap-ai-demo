import type { ShareRequest } from "@/contracts";
import { localDay } from "@/core/routine/today";
import type { Profile, CheckIn, RoutinePlan } from "@/db/schema";
import type { SensorMeasurement, VisionResult } from "@/contracts";

const day = localDay; // the user's calendar day: local midnight is still "yesterday" in UTC
const r2 = (n: number) => Math.round(n * 100) / 100;

/** Consented snapshot for the clinic: numbers only, never images. */
export function buildSharePayload(args: {
  shareId: string;
  profile: Profile;
  routine: RoutinePlan;
  checkIns: CheckIn[];
  measurements: SensorMeasurement[];
  scans: VisionResult[];
}): ShareRequest {
  const { profile, routine } = args;
  return {
    shareId: args.shareId,
    profile: {
      displayName: profile.displayName.slice(0, 60) || "Patient",
      skinTendency: profile.skinTendency,
      mainConcern: (profile.mainConcern || "").slice(0, 120),
      cityId: profile.cityId || "dhaka",
    },
    routine: {
      steps: [
        ...routine.morningSteps.map((s) => ({ id: s.id.slice(0, 40), blockId: s.blockId, period: "morning" as const })),
        ...routine.eveningSteps.map((s) => ({ id: s.id.slice(0, 40), blockId: s.blockId, period: "evening" as const })),
      ].slice(0, 20),
      changedAt: day(routine.changedAt),
    },
    checkIns: args.checkIns.slice(0, 90).map((c) => ({
      date: day(c.date),
      completedStepIds: c.completedStepIds.map((x) => x.slice(0, 40)).slice(0, 20),
      irritationLevel: c.irritationLevel,
      redFlags: c.redFlags,
      note: c.note ? c.note.slice(0, 200) : null,
    })),
    measurements: args.measurements.slice(0, 100).map((m) => ({
      endedAt: m.endedAt,
      source: m.source,
      hydrationAU: r2(m.hydrationAU),
      ...(m.ph !== undefined && { ph: r2(m.ph) }),
      ...(m.tewl !== undefined && { tewl: r2(m.tewl) }),
      ...(m.erythemaIndex !== undefined && { erythemaIndex: r2(m.erythemaIndex) }),
      ...(m.sebumUgCm2 !== undefined && { sebumUgCm2: r2(m.sebumUgCm2) }),
    })),
    scans: args.scans.slice(0, 40).map((v) => ({
      ts: v.ts,
      ...(v.faceAcne && { acneCount: v.faceAcne.count }),
      rednessIdx: r2(v.regions.length ? v.regions.reduce((a, r) => a + r.rednessIdx, 0) / v.regions.length : 0),
      ita: r2(v.ita),
    })),
  };
}
