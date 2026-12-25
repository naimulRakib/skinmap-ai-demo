import { VisionResultSchema } from "@/contracts";
import { CLOUD_PHOTO_CONSENT } from "@/lib/constants";
import { getLimiter, getPhotoAi } from "@/server/ai";

export const runtime = "nodejs";

const MAX_IMAGE_BYTES = 3 * 1024 * 1024;

/** POST multipart {image: JPEG, vision: JSON, consent}. Sends the photo to Claude; refuses without the explicit consent marker. */
export async function POST(req: Request) {
  if (Number(req.headers.get("content-length") ?? 0) > MAX_IMAGE_BYTES + 300_000) return Response.json({ error: "too_large" }, { status: 413 });
  const key = req.headers.get("x-forwarded-for")?.split(",")[0].trim() || "local";
  if (!getLimiter().take(key)) return Response.json({ error: "rate_limited" }, { status: 429 });

  const form = await req.formData().catch(() => null);
  const image = form?.get("image"), visionRaw = form?.get("vision");
  if (form?.get("consent") !== CLOUD_PHOTO_CONSENT) return Response.json({ error: "consent_required" }, { status: 403 });
  if (!(image instanceof File) || typeof visionRaw !== "string") return Response.json({ error: "bad_request" }, { status: 400 });
  if (image.size > MAX_IMAGE_BYTES) return Response.json({ error: "too_large" }, { status: 413 });

  const bytes = Buffer.from(await image.arrayBuffer());
  let json: unknown = null;
  try { json = JSON.parse(visionRaw); } catch { /* rejected below */ }
  const vision = VisionResultSchema.safeParse(json);
  if (!vision.success || bytes[0] !== 0xff || bytes[1] !== 0xd8) return Response.json({ error: "bad_request" }, { status: 400 });

  return Response.json(await getPhotoAi()(bytes.toString("base64"), vision.data));
}
