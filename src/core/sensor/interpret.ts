import type { SensorMeasurement } from "@/contracts";

export type Level = "low" | "normal" | "elevated";
export type MetricKey = "hydration" | "ph" | "tewl" | "sebum" | "erythema";

/**
 * Demo thresholds, deliberately coarse and zone-agnostic. Sources:
 * - hydration: Corneometer-style AU; < ~35 reads as dry, > ~75 as well hydrated
 * - pH: healthy skin surface is acidic, ~4.7 natural / <5.5 normal (Lambers 2006, Int J Cosmet Sci)
 * - TEWL: facial values above ~18 g/m²/h suggest a stressed barrier (closed-chamber estimate)
 * - sebum: Sebumeter-style µg/cm²; T-zone runs oilier than cheeks, so this is approximate
 * - erythema: Mexameter-like index; >15 is visibly redder than baseline in this demo's calibration
 * These are wellness indicators, not diagnoses.
 */
const RULES: Record<MetricKey, { low?: number; high: number }> = {
  hydration: { low: 35, high: 75 },
  ph: { low: 4.0, high: 5.5 },
  tewl: { high: 18 },
  sebum: { low: 50, high: 150 },
  erythema: { high: 15 },
};

export function levelOf(key: MetricKey, value: number): Level {
  const r = RULES[key];
  if (r.low !== undefined && value < r.low) return "low";
  if (value > r.high) return "elevated";
  return "normal";
}

export interface MetricReading {
  key: MetricKey;
  value: number;
  level: Level;
}

/** Levels for every metric the probe actually reported (optional ones may be absent). */
export function interpret(m: SensorMeasurement): MetricReading[] {
  const out: MetricReading[] = [{ key: "hydration", value: m.hydrationAU, level: levelOf("hydration", m.hydrationAU) }];
  const add = (key: MetricKey, v: number | undefined) => {
    if (v !== undefined) out.push({ key, value: v, level: levelOf(key, v) });
  };
  add("ph", m.ph);
  add("tewl", m.tewl);
  add("sebum", m.sebumUgCm2);
  add("erythema", m.erythemaIndex);
  return out;
}
