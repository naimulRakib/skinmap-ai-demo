import { ContributionMetaSchema } from "@/contracts";
import { createRateLimiter } from "@/server/ai/ratelimit";
import { expertOf, unauthorized } from "@/server/labeling/auth";
import { labeling } from "@/server/labeling/store";

export const runtime = "nodejs";
const MAX_IMAGE_BYTES = 3 * 1024 * 1024;
const limiter = createRateLimiter({ limit: 10, windowMs: 10 * 60_000 });

/** Experts: the queue + dataset statistics. */
export async function GET(req: Request) {
  const expert = expertOf(req);
  return expert ? Response.json({ expert: expert.name, demo: expert.demo, ...(await labeling.list(expert.id, expert.demo)) }, { headers: { "cache-control": "no-store" } }) : unauthorized();
}

/** The app: one consented photo + metadata. Returns a token that deletes it again. */
export async function POST(req: Request) {
  if (req.headers.get("sec-fetch-site") !== "same-origin") return unauthorized();
  if (Number(req.headers.get("content-length") ?? 0) > MAX_IMAGE_BYTES + 300_000) return Response.json({ error: "too_large" }, { status: 413 });
  if (!limiter.take("contribute")) return Response.json({ error: "rate_limited" }, { status: 429 });
  const form = await req.formData().catch(() => null);
  const image = form?.get("image"), raw = form?.get("meta");
  let json: unknown = null;
  try { json = JSON.parse(String(raw)); } catch { /* rejected below */ }
  const meta = ContributionMetaSchema.safeParse(json);
  if (!(image instanceof File) || !meta.success) return Response.json({ error: "bad_request" }, { status: 400 });
  const bytes = Buffer.from(await image.arrayBuffer());
  if (bytes.length > MAX_IMAGE_BYTES || bytes[0] !== 0xff || bytes[1] !== 0xd8) return Response.json({ error: "bad_image" }, { status: 400 });
  return Response.json(await labeling.contribute(bytes, meta.data), { status: 201 });
}
