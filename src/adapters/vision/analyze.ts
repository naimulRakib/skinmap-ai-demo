import { VisionResultSchema, type VisionResult } from "@/contracts";
import cachedSeed from "@/seeds/vision-cached.json";
import type { Pt } from "@/core/scan/regions";

export class AnalyzeError extends Error {}

/** Replayed result from the real pipeline, used when the vision service is down or the demo is forced offline. */
export function cachedVisionResult(): VisionResult {
  return { ...VisionResultSchema.parse(cachedSeed), ts: Date.now(), mode: "cached" };
}

/**
 * Sends the cropped face + its landmarks (normalised to the crop) to /api/vision/analyze.
 * Falls back to the cached result when the service is unreachable. A 422 (unusable image) is surfaced.
 */
export async function analyzeFace(image: Blob, landmarks: Pt[], opts: { forceOffline?: boolean } = {}): Promise<VisionResult> {
  if (opts.forceOffline) return cachedVisionResult();

  const body = new FormData();
  body.set("image", image, "face.jpg");
  body.set("landmarks", JSON.stringify(landmarks.map((p) => [Number(p.x.toFixed(5)), Number(p.y.toFixed(5))])));

  let res: Response;
  try {
    res = await fetch("/api/vision/analyze", { method: "POST", body });
  } catch {
    return cachedVisionResult();
  }
  if (res.status === 422) throw new AnalyzeError("unprocessable");
  if (!res.ok) return cachedVisionResult();

  const parsed = VisionResultSchema.safeParse(await res.json().catch(() => null));
  return parsed.success ? parsed.data : cachedVisionResult();
}
