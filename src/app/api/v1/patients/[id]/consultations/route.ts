import { ConsultationCreateSchema } from "@/contracts";
import { getBlock } from "@/core/routine/builder";
import { clinic } from "@/server/clinic/store";
import { json, rateLimited, readBody, staff, visiblePatient } from "@/server/clinic/http";

export const runtime = "nodejs";

/** GET: consultation history, newest first */
export async function GET(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const who = staff(req);
  if (who instanceof Response) return who;
  const { id } = await params;
  if (!(await visiblePatient(who, id))) return json({ error: "not_found" }, 404);
  return json({ patientId: id, consultations: await clinic.consultations(id) });
}

/** POST: record a consultation; routine changes are applied to the patient's plan */
export async function POST(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const who = staff(req);
  if (who instanceof Response) return who;
  const limited = rateLimited(req);
  if (limited) return limited;
  const { id } = await params;
  const body = await readBody(req, ConsultationCreateSchema);
  if (!body.ok) return body.res;
  const unknown = body.data.routineChanges.filter((c) => !getBlock(c.blockId)).map((c) => c.blockId);
  if (unknown.length) return json({ error: "bad_request", detail: `unknown routine block(s): ${unknown.join(", ")} (see /api/v1/blocks)` }, 400);
  if (!(await visiblePatient(who, id))) return json({ error: "not_found" }, 404);
  // a signed-in doctor writes under their own name
  const c = await clinic.addConsultation(id, { ...body.data, doctor: who.name ?? body.data.doctor });
  if (!c) return json({ error: "not_found" }, 404);
  return json({ consultation: c }, 201);
}
