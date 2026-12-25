import { SCAN_QUALITY } from "@/lib/constants";
import type { Pt } from "./regions";

/** Mirrors services/vision/vision_service/quality.py: keep the two in sync (parity test in scan.test.ts). */
const EDGE_L = 234, EDGE_R = 454, NOSE_TIP = 1, EYE_L = 33, EYE_R = 263, MOUTH = 13;
const PITCH_BASELINE = 0.62;
const PITCH_GAIN = 120;
export const BLUR_W = 256;

export type QualityReason = "blurry" | "too_dark" | "too_bright" | "off_angle" | "too_far" | "no_face";

/** Approximate head pose from 2D landmarks, in degrees. Fine for a gate, not for measurement. */
export function estimatePose(pts: Pt[]): { yaw: number; pitch: number } {
  const r = (pts[NOSE_TIP].x - pts[EDGE_L].x) / Math.max(pts[EDGE_R].x - pts[EDGE_L].x, 1e-6);
  const eyeY = (pts[EYE_L].y + pts[EYE_R].y) / 2;
  const p = (pts[NOSE_TIP].y - eyeY) / Math.max(pts[MOUTH].y - eyeY, 1e-6);
  return { yaw: (r - 0.5) * 180, pitch: (p - PITCH_BASELINE) * PITCH_GAIN };
}

/** Normalised bounding box of all landmarks. */
export function faceBox(pts: Pt[]) {
  let x0 = 1, y0 = 1, x1 = 0, y1 = 0;
  for (const p of pts) {
    if (p.x < x0) x0 = p.x;
    if (p.y < y0) y0 = p.y;
    if (p.x > x1) x1 = p.x;
    if (p.y > y1) y1 = p.y;
  }
  return { x0, y0, x1, y1, w: x1 - x0, h: y1 - y0 };
}

/**
 * Fraction of the frame covered by the face bounding box. The app shows a tall cut-out of the camera picture, so of a
 * wide (laptop) picture only a 3:4 cut-out counts: otherwise a face that fills the screen would still be "too far".
 */
export function faceFill(pts: Pt[], vw = 3, vh = 4): number {
  const b = faceBox(pts);
  return Math.max(0, b.w) * Math.max(1, vw / (vh * 0.75)) * Math.max(0, b.h);
}

/** Pixel crop rect around the face, grown by `margin` and clamped to the frame. */
export function cropRect(pts: Pt[], vw: number, vh: number, margin = 0.2) {
  const b = faceBox(pts);
  const mx = b.w * margin, my = b.h * margin;
  const x0 = Math.max(0, Math.floor((b.x0 - mx) * vw));
  const y0 = Math.max(0, Math.floor((b.y0 - my) * vh));
  const x1 = Math.min(vw, Math.ceil((b.x1 + mx) * vw));
  const y1 = Math.min(vh, Math.ceil((b.y1 + my) * vh));
  return { x: x0, y: y0, w: x1 - x0, h: y1 - y0 };
}

/** Rec.601 luma of RGBA pixels. */
export function toGray(rgba: Uint8ClampedArray | Uint8Array): Float32Array {
  const g = new Float32Array(rgba.length / 4);
  for (let i = 0, j = 0; j < g.length; i += 4, j++) g[j] = 0.299 * rgba[i] + 0.587 * rgba[i + 1] + 0.114 * rgba[i + 2];
  return g;
}

export function meanOf(a: Float32Array): number {
  let s = 0;
  for (let i = 0; i < a.length; i++) s += a[i];
  return a.length ? s / a.length : 0;
}

/** Variance of the 3x3 Laplacian over interior pixels. Higher = sharper. */
export function laplacianVariance(gray: Float32Array, w: number, h: number): number {
  if (w < 3 || h < 3) return 0;
  let sum = 0, sumSq = 0, n = 0;
  for (let y = 1; y < h - 1; y++) {
    for (let x = 1; x < w - 1; x++) {
      const i = y * w + x;
      const v = gray[i - 1] + gray[i + 1] + gray[i - w] + gray[i + w] - 4 * gray[i];
      sum += v;
      sumSq += v * v;
      n++;
    }
  }
  const mean = sum / n;
  return sumSq / n - mean * mean;
}

/** outer corner, inner corner, upper lid, lower lid of each eye */
const EYES = [[33, 133, 159, 145], [263, 362, 386, 374]] as const;
/** 90th percentile of the gray values in the two eye boxes. `at` maps a landmark to a pixel of `gray`. Mirrored in vision_service/quality.py. */
export function eyeWhite(gray: Float32Array | Uint8Array | number[], w: number, h: number, at: (i: number) => { x: number; y: number }): number {
  const v: number[] = [];
  for (const eye of EYES) {
    const p = eye.map(at), xs = p.map((q) => q.x), ys = p.map((q) => q.y);
    for (let y = Math.max(0, Math.floor(Math.min(...ys))); y <= Math.min(h - 1, Math.max(...ys)); y++)
      for (let x = Math.max(0, Math.floor(Math.min(...xs))); x <= Math.min(w - 1, Math.max(...xs)); x++) v.push(gray[y * w + x]);
  }
  v.sort((a, b) => a - b);
  return v.length ? v[Math.floor(v.length * 0.9)] : 0;
}

export interface QualityInput {
  hasFace: boolean;
  blur: number;
  brightness: number;
  /** brightness of the whites of the eyes, see eyeWhite() */
  eyeWhite?: number;
  yaw: number;
  pitch: number;
  fill: number;
}

export function assessQuality(q: QualityInput): { ok: boolean; reasons: QualityReason[] } {
  if (!q.hasFace) return { ok: false, reasons: ["no_face"] };
  const reasons: QualityReason[] = [];
  if (q.fill < SCAN_QUALITY.MIN_FACE_FILL) reasons.push("too_far");
  if (q.blur < SCAN_QUALITY.MIN_BLUR_SCORE) reasons.push("blurry");
  // a dark face is not a dark room: judge the light by the eyes, so the darkest skin is not turned away
  const lit = (q.eyeWhite ?? 0) >= SCAN_QUALITY.MIN_EYE_WHITE && q.brightness >= SCAN_QUALITY.MIN_BRIGHTNESS_ANY;
  if (q.brightness < SCAN_QUALITY.MIN_BRIGHTNESS && !lit) reasons.push("too_dark");
  if (q.brightness > SCAN_QUALITY.MAX_BRIGHTNESS) reasons.push("too_bright");
  if (Math.abs(q.yaw) > SCAN_QUALITY.MAX_YAW_DEG || Math.abs(q.pitch) > SCAN_QUALITY.MAX_PITCH_DEG) reasons.push("off_angle");
  return { ok: reasons.length === 0, reasons };
}
