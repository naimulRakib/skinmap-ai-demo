import { VisionResultSchema } from "@/contracts";

export const runtime = "nodejs";

const MAX_IMAGE_BYTES = 6 * 1024 * 1024;
// the learned models (acne detector + experimental wrinkle U-Net) run on CPU and can take several seconds;
// a timeout here would silently fall back to the cached demo result, so leave generous headroom
const TIMEOUT_MS = 40_000;

/**
 * Proxy to services/vision. The browser never talks to Python directly, so the
 * service URL stays server-side and responses are validated against the shared contract.
 * Face photos are forwarded to VISION_SERVICE_URL only: keep that on localhost / your LAN.
 */
export async function POST(req: Request) {
  const base = process.env.VISION_SERVICE_URL ?? "http://127.0.0.1:8000";

  let form: FormData;
  try {
    form = await req.formData();
  } catch {
    return Response.json({ error: "bad_request" }, { status: 400 });
  }
  const image = form.get("image");
  const landmarks = form.get("landmarks");
  if (!(image instanceof File) || typeof landmarks !== "string") {
    return Response.json({ error: "bad_request" }, { status: 400 });
  }
  if (image.size > MAX_IMAGE_BYTES || landmarks.length > 200_000) {
    return Response.json({ error: "too_large" }, { status: 413 });
  }

  const upstream = new FormData();
  upstream.set("image", image, "face.jpg");
  upstream.set("landmarks", landmarks);

  let res: Response;
  try {
    res = await fetch(`${base}/analyze`, { method: "POST", body: upstream, signal: AbortSignal.timeout(TIMEOUT_MS) });
  } catch {
    return Response.json({ error: "vision_unavailable" }, { status: 503 });
  }

  if (res.status === 422) {
    return Response.json({ error: "unprocessable", detail: await res.text() }, { status: 422 });
  }
  if (!res.ok) return Response.json({ error: "vision_error" }, { status: 502 });

  const parsed = VisionResultSchema.safeParse(await res.json().catch(() => null));
  if (!parsed.success) return Response.json({ error: "vision_bad_response" }, { status: 502 });
  return Response.json(parsed.data);
}
