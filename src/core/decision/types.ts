import type { DecisionState, AllowedAction, DataSource } from "@/db/schema";
import type { SkinSignals } from "@/core/fusion/signals";

export interface DecisionContext {
  adherence7d: number; // 0 to 100
  irritationMax7d: number; // 0 to 3
  irritationReports7d: number;
  redFlags: string[];
  /** false = no two scans that can be compared, so visualTrend says nothing */
  scanComparable: boolean;
  scanCount14d: number;
  checkinCount7d: number;
  visualTrend: -1 | 0 | 1; // -1: worse, 0: neutral, 1: better
  daysSinceRoutineChange: number;
  /** fused probe/camera signals; absent when no probe data exists */
  skin?: SkinSignals;
}

export interface RuleResult {
  state: DecisionState;
  reasons: string[];
  allowedActions: AllowedAction[];
  routineChange: "none" | "simplify" | "pause";
  copyKey: string;
}

export interface EngineResult extends RuleResult {
  inputsUsed: { field: string; value: unknown; source: DataSource }[];
}

export interface DecisionRule {
  id: string;
  evaluate: (ctx: DecisionContext) => RuleResult | null;
}
