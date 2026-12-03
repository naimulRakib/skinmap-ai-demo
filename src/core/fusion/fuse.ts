import type { MetricSource, SensorMeasurement, SkinMetric, SkinState, VisionResult } from "@/contracts";
import { levelOf, type Level } from "@/core/sensor/interpret";

/**
 * Fusion: camera + probe + self-report + environment -> one SkinState.
 *
 * Honesty rules (enforced here, not just in the UI):
 *  - wrinkleDensity comes from an EXPERIMENTAL, unvalidated model and is deliberately never fused or used for decisions.
 *  - hydration, barrier stress (TEWL / pH) and sebum come ONLY from the probe; the camera never produces them.
 *  - camera-only metrics are visual indicators (shine, spots, visible lesions) and carry lower confidence.
 *  - anything derived from the simulator, or from a cached demo scan, is labelled "simulated".
 *  - stale data fades (24 h decay) and is dropped after 48 h; confidence is carried per metric.
 */

export interface FuseInput {
  now: number;
  /** probe measurements, any zone, any order */
  measurements: SensorMeasurement[];
  vision?: VisionResult | null;
  /** latest self-reported irritation (check-in) */
  irritationLevel?: 0 | 1 | 2 | 3 | null;
  environment?: { tempC: number; humidityPct: number; uvIndex?: number } | null;
}

const HOUR = 3_600_000;
export const MAX_AGE_MS = 48 * HOUR;
const DECAY_MS = 24 * HOUR;

const clamp = (v: number, lo = 0, hi = 100) => Math.min(hi, Math.max(lo, v));
const round1 = (v: number) => Math.round(v * 10) / 10;
const mean = (xs: number[]) => xs.reduce((a, b) => a + b, 0) / xs.length;

function levelFromValue(v: number, low: number, high: number): Level {
  return v < low ? "low" : v > high ? "elevated" : "normal";
}

function metric(value: number, level: Level, confidence: number, source: MetricSource): SkinMetric {
  return { value: round1(clamp(value)), level, confidence: round1(clamp(confidence, 0, 1) * 100) / 100, source };
}

interface Agg {
  mean: number;
  /** mean of quality x freshness over contributing measurements, 0..1 */
  confidence: number;
  allSim: boolean;
}

export function fuseSkinState(input: FuseInput): SkinState {
  const { now } = input;

  // latest measurement per zone, fresh enough
  const latest = new Map<string, SensorMeasurement>();
  for (const m of [...input.measurements].sort((a, b) => b.endedAt - a.endedAt)) {
    const age = now - m.endedAt;
    if (age > MAX_AGE_MS || latest.has(m.zone)) continue;
    latest.set(m.zone, m);
  }
  const ms = [...latest.values()];
  const weight = (m: SensorMeasurement) => Math.max(0.01, m.quality * Math.exp(-Math.max(0, now - m.endedAt) / DECAY_MS));

  const agg = (pick: (m: SensorMeasurement) => number | undefined): Agg | null => {
    const rows = ms.map((m) => ({ m, v: pick(m) })).filter((r): r is { m: SensorMeasurement; v: number } => typeof r.v === "number");
    if (rows.length === 0) return null;
    const w = rows.map((r) => weight(r.m));
    const total = w.reduce((a, b) => a + b, 0);
    return {
      mean: rows.reduce((s, r, i) => s + r.v * w[i], 0) / total,
      confidence: mean(w),
      allSim: rows.every((r) => r.m.source === "sim"),
    };
  };
  const sensorLabel = (sim: boolean): MetricSource => (sim ? "simulated" : "sensor");

  // ── camera helpers ────────────────────────────────────────────────────
  const v = input.vision && now - input.vision.ts <= MAX_AGE_MS ? input.vision : null;
  const cached = v?.mode === "cached";
  const camLabel: MetricSource = cached ? "simulated" : "camera";
  const camFactor = v ? (v.quality.ok ? 1 : 0.6) * (cached ? 0.5 : 1) : 0;
  const region = (names: string[]) => (v ? v.regions.filter((r) => names.includes(r.name)) : []);
  const regionConf = (rs: { confidence: number }[]) => (rs.length ? mean(rs.map((r) => r.confidence)) * camFactor : 0);

  // ── hydration (probe only) ────────────────────────────────────────────
  const hyd = agg((m) => m.hydrationAU);
  const hydration = hyd ? metric(hyd.mean, levelOf("hydration", hyd.mean), hyd.confidence, sensorLabel(hyd.allSim)) : undefined;

  // ── barrier stress (probe only: TEWL and/or pH) ───────────────────────
  const tewl = agg((m) => m.tewl);
  const ph = agg((m) => m.ph);
  let barrierStress: SkinMetric | undefined;
  if (tewl || ph) {
    const parts: number[] = [];
    if (tewl) parts.push(clamp((tewl.mean / 40) * 100));
    if (ph) parts.push(clamp(((ph.mean - 4.7) / 1.6) * 100));
    const elevated = (tewl && levelOf("tewl", tewl.mean) === "elevated") || (ph && levelOf("ph", ph.mean) === "elevated");
    const src = [tewl, ph].filter((a): a is Agg => !!a);
    barrierStress = metric(mean(parts), elevated ? "elevated" : "normal", mean(src.map((a) => a.confidence)), sensorLabel(src.every((a) => a.allSim)));
  }

  // ── oiliness: sebum (probe) + shine (camera, weaker) ──────────────────
  const sebum = agg((m) => m.sebumUgCm2);
  const tzone = region(["forehead", "nose"]);
  const shineValue = tzone.length ? clamp(mean(tzone.map((r) => r.shineIdx)) * 400) : null;
  let oiliness: SkinMetric | undefined;
  if (sebum) {
    const sValue = clamp((sebum.mean / 250) * 100);
    const lvl = levelOf("sebum", sebum.mean);
    if (shineValue !== null) {
      oiliness = metric(0.75 * sValue + 0.25 * shineValue, lvl, 0.75 * sebum.confidence + 0.25 * regionConf(tzone),
        sebum.allSim || cached ? "simulated" : "fused");
    } else {
      oiliness = metric(sValue, lvl, sebum.confidence, sensorLabel(sebum.allSim));
    }
  } else if (shineValue !== null) {
    oiliness = metric(shineValue, levelFromValue(shineValue, 15, 55), regionConf(tzone) * 0.7, camLabel);
  }

  // ── sensitivity: erythema (probe) + irritation (self-report) + redness (camera, weak) ──
  const ery = agg((m) => m.erythemaIndex);
  const cheeks = region(["leftCheek", "rightCheek"]);
  const camRedness = cheeks.length ? clamp(((mean(cheeks.map((r) => r.rednessIdx)) - 12) / 12) * 100) : null;
  const irr = input.irritationLevel;
  const comps: { value: number; weight: number; conf: number }[] = [];
  if (ery) comps.push({ value: clamp((ery.mean / 30) * 100), weight: 0.45, conf: ery.confidence });
  if (typeof irr === "number") comps.push({ value: (irr / 3) * 100, weight: 0.35, conf: 0.9 });
  if (camRedness !== null) comps.push({ value: camRedness, weight: 0.2, conf: regionConf(cheeks) * 0.7 });
  let sensitivity: SkinMetric | undefined;
  if (comps.length) {
    const tw = comps.reduce((a, c) => a + c.weight, 0);
    const value = comps.reduce((a, c) => a + c.value * c.weight, 0) / tw;
    const conf = comps.reduce((a, c) => a + c.conf * c.weight, 0) / tw;
    const kinds = (ery ? 1 : 0) + (typeof irr === "number" ? 1 : 0) + (camRedness !== null ? 1 : 0);
    const sim = (!ery || ery.allSim) && (camRedness === null || cached);
    const source: MetricSource = kinds === 1
      ? ery ? sensorLabel(ery.allSim) : typeof irr === "number" ? "self_report" : camLabel
      : sim && (ery || camRedness !== null) ? "simulated" : "fused";
    // An elevated probe reading stands on its own: redness shows on the probe before the user feels
    // irritation, so a self-reported "0" must not average it away.
    const probeElevated = !!ery && levelOf("erythema", ery.mean) === "elevated";
    sensitivity = metric(value, probeElevated || value >= 50 ? "elevated" : "normal", conf, source);
  }

  // ── pigmentation & acne (camera only) ─────────────────────────────────
  const skinRegions = region(["forehead", "nose", "leftCheek", "rightCheek", "chin"]);
  const pigmentation = skinRegions.length
    ? metric(clamp(mean(skinRegions.map((r) => r.spotAreaPct)) * 10), levelFromValue(mean(skinRegions.map((r) => r.spotAreaPct)) * 10, 0, 50), regionConf(skinRegions), camLabel)
    : undefined;

  const withAcne = skinRegions.filter((r) => r.acneLesions !== undefined);
  let acneLoad: SkinMetric | undefined;
  if (withAcne.length || v?.faceAcne) {
    // the vision service already applies the score threshold tuned on validation data: count what it returned.
    // Prefer the whole-face count: the 5 display regions contain only about a third of all lesions.
    // Levels follow the Hayashi bands ACNE04 uses: up to 5 lesions is mild, more is moderate or worse.
    const count = v?.faceAcne?.count ?? withAcne.reduce((n, r) => n + (r.acneLesions ?? []).length, 0);
    acneLoad = metric(count * 2, count > 5 ? "elevated" : "normal", regionConf(withAcne.length ? withAcne : skinRegions), camLabel);
  }

  // ── environment ───────────────────────────────────────────────────────
  const newest = [...ms].sort((a, b) => b.endedAt - a.endedAt)[0];
  const environment = input.environment ?? (newest ? { tempC: round1(newest.ambientTempC), humidityPct: Math.round(newest.ambientRH) } : undefined);

  const metrics = { hydration, barrierStress, oiliness, sensitivity, pigmentation, acneLoad };
  const present = Object.values(metrics).filter((m): m is SkinMetric => !!m);
  const sources = [...new Set(present.map((m) => m.source))];

  return {
    v: 1,
    ts: now,
    ...metrics,
    ...(environment ? { environment } : {}),
    sources,
    confidence: present.length ? Math.round(mean(present.map((m) => m.confidence)) * 100) / 100 : 0,
  };
}
