import type { DailyRecord, Patient } from "@/contracts";
import type { SensorMeasurement } from "@/contracts";
import { buildDecisionContext } from "@/core/decision/context";
import { decide } from "@/core/decision/engine";
import { fuseSkinState } from "@/core/fusion/fuse";
import { skinSignals } from "@/core/fusion/signals";
import { getBlock } from "@/core/routine/builder";
import type { CheckIn, RoutinePlan, RoutineStep } from "@/db/schema";

/** One day as observed, before the decision engine runs. */
export interface RawDay {
  date: string; // YYYY-MM-DD
  checkedIn: boolean;
  stepsDone: string[];
  irritation: 0 | 1 | 2 | 3;
  redFlags: DailyRecord["redFlags"];
  note: string | null;
  sensor?: DailyRecord["sensor"];
  scan?: DailyRecord["scan"];
}

const DAY = 86_400_000;
const noon = (date: string) => Date.parse(`${date}T12:00:00Z`);

export function isoDay(ms: number): string {
  return new Date(ms).toISOString().slice(0, 10);
}

/** The app's RoutinePlan shape, rebuilt from the clinic's step list (the engine only needs counts and dates). */
export function toRoutinePlan(patientId: string, routine: Patient["routine"]): RoutinePlan {
  const toStep = (s: Patient["routine"]["steps"][number], i: number): RoutineStep => {
    const b = getBlock(s.blockId);
    return {
      id: s.id, blockId: s.blockId, nameBn: b?.nameBn ?? s.blockId, whyBn: b?.whyBn ?? "", order: i + 1,
      contentSource: b?.source ?? "general-guidelines", contentStatus: "draft_review_planned",
    };
  };
  const changedAt = new Date(`${routine.changedAt}T00:00:00Z`);
  return {
    id: `routine-${patientId}`,
    profileId: patientId,
    morningSteps: routine.steps.filter((s) => s.period === "morning").map(toStep),
    eveningSteps: routine.steps.filter((s) => s.period === "evening").map(toStep),
    createdAt: changedAt,
    changedAt,
    source: "rule-derived",
    isFrozen: false,
  };
}

function sensorMeasurement(date: string, s: NonNullable<RawDay["sensor"]>): SensorMeasurement {
  const t = noon(date);
  return {
    deviceId: "clinic", source: s.source, zone: "leftCheek", startedAt: t - 8000, endedAt: t, samples: 25,
    skinTempC: 32.5, ambientTempC: 29, ambientRH: 70, hydrationAU: s.hydration ?? 50,
    ...(s.ph !== undefined ? { ph: s.ph } : {}),
    ...(s.tewl !== undefined ? { tewl: s.tewl } : {}),
    ...(s.erythema !== undefined ? { erythemaIndex: s.erythema } : {}),
    ...(s.sebum !== undefined ? { sebumUgCm2: s.sebum } : {}),
    quality: 0.9,
  };
}

/**
 * Runs every day through the same fusion + decision engine the patient app uses, with that day's 7-day
 * check-in window, the day's probe reading and the scans of the preceding 14 days.
 */
export function computeDays(patientId: string, routine: Patient["routine"], raw: RawDay[]): DailyRecord[] {
  const plan = toRoutinePlan(patientId, routine);
  const stepsPlanned = plan.morningSteps.length + plan.eveningSteps.length;
  const sorted = [...raw].sort((a, b) => a.date.localeCompare(b.date));

  return sorted.map((d) => {
    const today = noon(d.date);
    const window = sorted.filter((x) => x.checkedIn && noon(x.date) <= today && noon(x.date) > today - 7 * DAY);
    const checkIns: CheckIn[] = window.map((x) => ({
      id: `${patientId}-${x.date}`, profileId: patientId, date: new Date(noon(x.date)), completedStepIds: x.stepsDone,
      irritationLevel: x.irritation, redFlags: x.redFlags, note: x.note, source: "user-reported", isSynthetic: true,
    }));
    const scans14 = sorted.filter((x) => x.scan && noon(x.date) <= today && noon(x.date) > today - 14 * DAY).length;
    const skin = fuseSkinState({
      now: today,
      measurements: d.sensor ? [sensorMeasurement(d.date, d.sensor)] : [],
      irritationLevel: d.checkedIn ? d.irritation : null,
    });
    const ctx = buildDecisionContext({
      checkIns, plan, today: new Date(today), skin: skinSignals(skin), scanCount14d: scans14,
    });
    const result = decide(ctx);
    return {
      date: d.date,
      stepsPlanned,
      stepsDone: d.checkedIn ? d.stepsDone : [],
      adherencePct: d.checkedIn && stepsPlanned ? Math.round((d.stepsDone.length / stepsPlanned) * 100) : 0,
      checkedIn: d.checkedIn,
      irritation: d.checkedIn ? d.irritation : 0,
      redFlags: d.checkedIn ? d.redFlags : [],
      note: d.checkedIn ? d.note : null,
      ...(d.sensor ? { sensor: d.sensor } : {}),
      ...(d.scan ? { scan: d.scan } : {}),
      decisionState: result.state,
      decisionReasons: result.reasons,
    };
  });
}
