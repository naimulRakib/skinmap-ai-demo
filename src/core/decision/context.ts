import type { CheckIn, RoutinePlan } from "@/db/schema";
import type { SkinSignals } from "@/core/fusion/signals";
import type { DecisionContext } from "./types";

const DAY_MS = 86_400_000;

export interface ContextInput {
  checkIns: CheckIn[];
  plan: RoutinePlan | null;
  today: Date;
  skin?: SkinSignals;
  /** from scanEvidence(); the defaults are for the synthetic clinic cohort only */
  scanCount14d?: number;
  visualTrend?: -1 | 0 | 1;
  scanComparable?: boolean;
}

/**
 * Builds the engine input from stored data. Adherence is a PERCENT (0..100), as the engine and
 * DECISION_THRESHOLDS expect: the page used to pass a 0..1 fraction, which always read as "low".
 */
export function buildDecisionContext(i: ContextInput): DecisionContext {
  const { checkIns, plan } = i;
  const irritationMax7d = checkIns.length ? Math.max(...checkIns.map((c) => c.irritationLevel)) : 0;
  const redFlags = Array.from(new Set(checkIns.flatMap((c) => c.redFlags)));

  let adherence7d = 100;
  if (checkIns.length > 0 && plan) {
    const perDay = plan.morningSteps.length + plan.eveningSteps.length;
    const done = checkIns.reduce((s, c) => s + c.completedStepIds.length, 0);
    const expected = checkIns.length * perDay;
    adherence7d = expected > 0 ? Math.min(100, Math.round((done / expected) * 100)) : 100;
  }

  const daysSinceRoutineChange = plan
    ? Math.floor((i.today.getTime() - new Date(plan.changedAt).getTime()) / DAY_MS)
    : 100;

  return {
    adherence7d,
    irritationMax7d,
    irritationReports7d: checkIns.filter((c) => c.irritationLevel > 0).length,
    redFlags,
    scanComparable: i.scanComparable ?? true,
    scanCount14d: i.scanCount14d ?? 2,
    checkinCount7d: checkIns.length,
    visualTrend: i.visualTrend ?? 0,
    daysSinceRoutineChange,
    ...(i.skin ? { skin: i.skin } : {}),
  };
}
