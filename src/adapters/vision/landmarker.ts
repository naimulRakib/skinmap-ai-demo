import type { FaceLandmarker } from "@mediapipe/tasks-vision";

export const WASM_PATH = "/mediapipe/wasm";
export const MODEL_PATH = "/models/face_landmarker.task";

let cached: Promise<FaceLandmarker> | null = null;
let cachedImage: Promise<FaceLandmarker> | null = null;

/** Loads MediaPipe once per page (survives React strict-mode remounts). GPU first, CPU fallback. */
export function getLandmarker(): Promise<FaceLandmarker> {
  if (!cached) {
    cached = create().catch((e) => {
      cached = null; // allow retry
      throw e;
    });
  }
  return cached;
}

/** A separate IMAGE-mode instance for still photos (the VIDEO-mode one needs monotonic timestamps). */
export function getImageLandmarker(): Promise<FaceLandmarker> {
  if (!cachedImage) {
    cachedImage = create("IMAGE").catch((e) => {
      cachedImage = null;
      throw e;
    });
  }
  return cachedImage;
}

async function create(runningMode: "VIDEO" | "IMAGE" = "VIDEO"): Promise<FaceLandmarker> {
  const { FaceLandmarker, FilesetResolver } = await import("@mediapipe/tasks-vision");
  const fileset = await FilesetResolver.forVisionTasks(WASM_PATH);
  const opts = (delegate: "GPU" | "CPU") => ({
    baseOptions: { modelAssetPath: MODEL_PATH, delegate },
    runningMode,
    numFaces: 1,
  });
  try {
    return await FaceLandmarker.createFromOptions(fileset, opts("GPU"));
  } catch {
    return await FaceLandmarker.createFromOptions(fileset, opts("CPU"));
  }
}
