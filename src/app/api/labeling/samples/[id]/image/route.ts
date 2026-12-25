import { expertOf, unauthorized } from "@/server/labeling/auth";
import { labeling } from "@/server/labeling/store";

export const runtime = "nodejs";

export async function GET(req: Request, { params }: { params: Promise<{ id: string }> }) {
  if (!(await expertOf(req))) return unauthorized();
  const img = await labeling.image((await params).id);
  if (!img) return Response.json({ error: "not_found" }, { status: 404 });
  return new Response(new Uint8Array(img.body), { headers: { "content-type": img.type, "cache-control": "no-store", "x-content-type-options": "nosniff" } });
}
