import { ShareRequestSchema } from "@/contracts";
import { clinic } from "@/server/clinic/store";
import { authorize, json, rateLimited, readBody } from "@/server/clinic/http";
import { summarize } from "@/server/clinic/stats";

export const runtime = "nodejs";

/** POST /api/v1/share : the patient app shares a consented snapshot (numbers only, never images) */
export async function POST(req: Request) {
  const denied = authorize(req) ?? rateLimited(req);
  if (denied) return denied;
  const body = await readBody(req, ShareRequestSchema);
  if (!body.ok) return body.res;
  const p = await clinic.share(body.data);
  return json({ patientId: p.id, summary: summarize(p, await clinic.consultations(p.id)) }, 201);
}
