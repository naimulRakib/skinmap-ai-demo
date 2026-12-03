import type { SensorMeasurement, SensorPacket } from "./sensor.ts";

const mean = (xs: number[]) => xs.reduce((a, b) => a + b, 0) / xs.length;
const meanOpt = (xs: Array<number | undefined>) => {
  const v = xs.filter((x): x is number => typeof x === "number");
  return v.length ? mean(v) : undefined;
};
const stdev = (xs: number[]) => {
  const m = mean(xs);
  return Math.sqrt(mean(xs.map((x) => (x - m) ** 2)));
};

export const DEFAULT_SETTLE_MS = 3000;

/**
 * Collapse a window of packets into one measurement.
 * Only the latest contiguous on-skin run is used, and its first `settleMs`
 * are dropped (pH electrode and TEWL chamber need time to stabilise), unless
 * that would leave nothing. Returns null if the probe never touched skin.
 * Quality combines sample count (full at >= 10) and hydration stability.
 */
export function averagePackets(
  packets: SensorPacket[],
  settleMs: number = DEFAULT_SETTLE_MS,
): SensorMeasurement | null {
  let run: SensorPacket[] = [];
  for (const x of packets) {
    if (x.contact) run.push(x);
    else run = [];
  }
  if (run.length === 0) return null;
  const settled = run.filter((x) => x.ts - run[0].ts >= settleMs);
  const p = settled.length > 0 ? settled : run;
  const hyd = p.map((x) => x.hydrationAU);
  const countScore = Math.min(1, p.length / 10);
  const stability = Math.max(0, 1 - stdev(hyd) / Math.max(1, mean(hyd)) / 0.25);
  return {
    deviceId: p[0].deviceId,
    source: p[0].source,
    zone: p[p.length - 1].zone,
    startedAt: p[0].ts,
    endedAt: p[p.length - 1].ts,
    samples: p.length,
    skinTempC: mean(p.map((x) => x.skinTempC)),
    ambientTempC: mean(p.map((x) => x.ambientTempC)),
    ambientRH: mean(p.map((x) => x.ambientRH)),
    tewl: meanOpt(p.map((x) => x.tewl)),
    hydrationAU: mean(hyd),
    ph: meanOpt(p.map((x) => x.ph)),
    sebumUgCm2: meanOpt(p.map((x) => x.sebumUgCm2)),
    melaninIndex: meanOpt(p.map((x) => x.melaninIndex)),
    erythemaIndex: meanOpt(p.map((x) => x.erythemaIndex)),
    quality: Number((countScore * stability).toFixed(3)),
  };
}
