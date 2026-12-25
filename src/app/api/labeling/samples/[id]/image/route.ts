import { expertOf, unauthorized } from "@/server/labeling/auth";
import { labeling } from "@/server/labeling/store";

export const runtime = "nodejs";

export async function GET(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const expert = expertOf(req);
  if (!expert) return unauthorized();
  const img = await labeling.image((await params).id, expert.demo);
  if (!img) return Response.json({ error: "not_found" }, { status: 404 });
  return new Response(new Uint8Array(img.body), { headers: { "content-type": img.type, "cache-control": "no-store", "x-content-type-options": "nosniff" } });
}
