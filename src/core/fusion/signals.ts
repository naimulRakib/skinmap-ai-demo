import type { SkinState } from "@/contracts";

/** Minimum metric confidence before a fused signal may influence the decision engine. */
export const SIGNAL_MIN_CONFIDENCE = 0.5;

export interface SkinSignals {
  /** probe says barrier is stressed (high TEWL and/or alkaline pH) */
  barrierStress: boolean;
  /** redness above baseline from probe/camera (not from self-report alone: irritation has its own rules) */
  sensitivityHigh: boolean;
  /** overall fused confidence, 0..1 */
  confidence: number;
}

/** Condense a SkinState into the booleans the decision engine consumes. */
export function skinSignals(skin: SkinState | null | undefined): SkinSignals | undefined {
  if (!skin) return undefined;
  const b = skin.barrierStress;
  const s = skin.sensitivity;
  const barrierStress = !!b && b.level === "elevated" && b.confidence >= SIGNAL_MIN_CONFIDENCE;
  const sensitivityHigh = !!s && s.level === "elevated" && s.confidence >= SIGNAL_MIN_CONFIDENCE && s.source !== "self_report";
  if (!b && !s) return undefined;
  return { barrierStress, sensitivityHigh, confidence: skin.confidence };
}
