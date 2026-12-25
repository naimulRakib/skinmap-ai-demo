import { PhotoAnalysisSchema, TRAINING_CONSENT_VERSION, type ContributionMeta, type Lesion, type PhotoAnalysis, type VisionResult } from "@/contracts";
import { localPhotoAnalysis } from "@/core/fusion/photo-template";
import { CLOUD_PHOTO_CONSENT } from "@/lib/constants";

/** Sends the photo to Claude through our server. Call only after the user agreed. Falls back to the local summary. */
export async function analyzeInCloud(photo: Blob, vision: VisionResult, forceOffline: boolean): Promise<PhotoAnalysis> {
  if (!forceOffline) {
    const body = new FormData();
    body.set("image", photo, "face.jpg");
    body.set("vision", JSON.stringify(vision));
    body.set("consent", CLOUD_PHOTO_CONSENT);
    try {
      const res = await fetch("/api/ai/photo", { method: "POST", body });
      const p = res.ok ? PhotoAnalysisSchema.safeParse(await res.json()) : null;
      if (p?.success) return p.data;
    } catch { /* fall through */ }
  }
  return { ...localPhotoAnalysis(vision), reason: "offline" };
}

/** The detector's boxes as circles, in the labelling format. A cached result belongs to another photo: no suggestions then. */
export function suggestionsFrom(v: VisionResult): Lesion[] {
  if (v.mode !== "live") return [];
  const c = (x: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, x));
  return (v.faceAcne?.lesions ?? []).slice(0, 300).map((l) => {
    const [x, y, w, h] = l.bbox;
    return { x: c(x + w / 2, 0, 1), y: c(y + h / 2, 0, 1), r: c(w / 2, 0.002, 0.25), cls: l.cls };
  });
}

export async function contributePhoto(photo: Blob, meta: Omit<ContributionMeta, "consentVersion">): Promise<{ id: string; withdrawToken: string } | null> {
  const body = new FormData();
  body.set("image", photo, "face.jpg");
  body.set("meta", JSON.stringify({ ...meta, consentVersion: TRAINING_CONSENT_VERSION }));
  try {
    const res = await fetch("/api/labeling/samples", { method: "POST", body });
    return res.ok ? await res.json() : null;
  } catch {
    return null;
  }
}

/** True when the photo is gone from the server (also when it had been deleted before). */
export async function withdrawPhoto(id: string, token: string): Promise<boolean> {
  try {
    const res = await fetch(`/api/labeling/samples/${id}`, { method: "DELETE", headers: { "x-withdraw-token": token } });
    return res.ok || res.status === 404;
  } catch {
    return false;
  }
}
