import { clinic } from "@/server/clinic/store";
import { summarize } from "@/server/clinic/stats";
import { json, rateLimited, staff, visiblePatient } from "@/server/clinic/http";
import { getDoctorAi } from "@/server/ai";

export const runtime = "nodejs";

/** POST /api/v1/patients/{id}/ai-brief : decision-support brief over the patient's day-by-day record */
export async function POST(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const who = staff(req);
  if (who instanceof Response) return who;
  const limited = rateLimited(req);
  if (limited) return limited;
  const { id } = await params;
  const p = await visiblePatient(who, id);
  if (!p) return json({ error: "not_found" }, 404);
  const brief = await getDoctorAi().brief(p, summarize(p, await clinic.consultations(id)));
  return json({ patientId: id, brief, notice: "Decision support only. The treating doctor decides." });
}
