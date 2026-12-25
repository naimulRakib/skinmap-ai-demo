import { LabelInputSchema } from "@/contracts";
import { expertOf, unauthorized } from "@/server/labeling/auth";
import { labeling } from "@/server/labeling/store";

export const runtime = "nodejs";

export async function POST(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const expert = expertOf(req);
  if (!expert) return unauthorized();
  const body = LabelInputSchema.safeParse(await req.json().catch(() => null));
  if (!body.success) return Response.json({ error: "bad_request" }, { status: 400 });
  const status = await labeling.label((await params).id, expert.id, body.data, expert.demo);
  return status ? Response.json({ status }) : Response.json({ error: "not_found" }, { status: 404 });
}
