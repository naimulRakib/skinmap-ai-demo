import { ConsultationCreateSchema } from "@/contracts";
import { getBlock } from "@/core/routine/builder";
import { clinic } from "@/server/clinic/store";
import { authorize, json, rateLimited, readBody } from "@/server/clinic/http";

export const runtime = "nodejs";

/** GET: consultation history, newest first */
export async function GET(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const denied = authorize(req);
  if (denied) return denied;
  const { id } = await params;
  if (!(await clinic.patient(id))) return json({ error: "not_found" }, 404);
  return json({ patientId: id, consultations: await clinic.consultations(id) });
}

/** POST: record a consultation; routine changes are applied to the patient's plan */
export async function POST(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const denied = authorize(req) ?? rateLimited(req);
  if (denied) return denied;
  const { id } = await params;
  const body = await readBody(req, ConsultationCreateSchema);
  if (!body.ok) return body.res;
  const unknown = body.data.routineChanges.filter((c) => !getBlock(c.blockId)).map((c) => c.blockId);
  if (unknown.length) return json({ error: "bad_request", detail: `unknown routine block(s): ${unknown.join(", ")} (see /api/v1/blocks)` }, 400);
  const c = await clinic.addConsultation(id, body.data);
  if (!c) return json({ error: "not_found" }, 404);
  return json({ consultation: c }, 201);
}
