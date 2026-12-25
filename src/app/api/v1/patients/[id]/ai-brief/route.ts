import { clinic } from "@/server/clinic/store";
import { summarize } from "@/server/clinic/stats";
import { authorize, json, rateLimited } from "@/server/clinic/http";
import { getDoctorAi } from "@/server/ai";

export const runtime = "nodejs";

/** POST /api/v1/patients/{id}/ai-brief : decision-support brief over the patient's day-by-day record */
export async function POST(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const denied = authorize(req) ?? rateLimited(req);
  if (denied) return denied;
  const { id } = await params;
  const p = await clinic.patient(id);
  if (!p) return json({ error: "not_found" }, 404);
  const brief = await getDoctorAi().brief(p, summarize(p, await clinic.consultations(id)));
  return json({ patientId: id, brief, notice: "Decision support only. The treating doctor decides." });
}
