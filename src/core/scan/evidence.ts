import type { VisionResult } from "@/contracts";
import type { Scan } from "@/db/schema";
import { isComparable } from "./comparability";

/** What the decision engine may conclude from the user's own scans. Thresholds are hypotheses awaiting dermatologist review. */
export interface ScanEvidence { scanCount14d: number; scanComparable: boolean; visualTrend: -1 | 0 | 1 }

const WINDOW = 14 * 86_400_000;
/** scans closer together than this show the same skin: no trend */
const MIN_GAP = 20 * 3_600_000;
const MAX_BRIGHTNESS_DIFF = 40;
const MAX_ANGLE_DIFF = 12;

const redness = (r: VisionResult) => (r.regions.length ? r.regions.reduce((a, x) => a + x.rednessIdx, 0) / r.regions.length : null);

/** Same light, same angle, same measurement: otherwise a difference says nothing about the skin. */
export function comparable(a: VisionResult, b: VisionResult): boolean {
  return Math.abs(a.ts - b.ts) >= MIN_GAP
    && Math.abs(a.quality.brightness - b.quality.brightness) <= MAX_BRIGHTNESS_DIFF
    && Math.abs(a.quality.yaw - b.quality.yaw) <= MAX_ANGLE_DIFF && Math.abs(a.quality.pitch - b.quality.pitch) <= MAX_ANGLE_DIFF
    && !!a.faceAcne === !!b.faceAcne && a.models?.acne?.version === b.models?.acne?.version
    && a.regions.length > 0 && b.regions.length > 0;
}

/** Only a change larger than the scan-to-scan noise counts. 1 better, -1 worse. A worse sign wins over a better one. */
export function trendBetween(before: VisionResult, now: VisionResult): -1 | 0 | 1 {
  const signs: number[] = [];
  if (before.faceAcne && now.faceAcne) {
    const d = now.faceAcne.count - before.faceAcne.count;
    signs.push(Math.abs(d) >= Math.max(3, before.faceAcne.count * 0.3) ? -Math.sign(d) : 0);
  }
  const r0 = redness(before), r1 = redness(now);
  if (r0 !== null && r1 !== null) signs.push(Math.abs(r1 - r0) >= 2 ? -Math.sign(r1 - r0) : 0);
  return signs.includes(-1) ? -1 : signs.includes(1) ? 1 : 0;
}

/** results: newest first. Replayed demo results and poor photos are not evidence. */
export function scanEvidence(results: VisionResult[], now: number): ScanEvidence {
  const good = results.filter((r) => r.mode === "live" && r.quality.ok && now - r.ts <= WINDOW).sort((a, b) => b.ts - a.ts);
  const latest = good[0];
  const before = latest && good.slice(1).find((r) => comparable(r, latest));
  return { scanCount14d: good.length, scanComparable: !!before, visualTrend: before ? trendBetween(before, latest) : 0 };
}

/** The demo personas' scripted scans have lighting data but no measurements, so they never show a trend. */
export function seededEvidence(scans: Scan[], now: number): ScanEvidence {
  const recent = scans.filter((s) => now - new Date(s.capturedAt).getTime() <= 31 * 86_400_000);
  return { scanCount14d: recent.length, scanComparable: recent.length > 1 && isComparable(recent[0], recent[1]), visualTrend: 0 };
}
