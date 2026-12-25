import { clinic } from "@/server/clinic/store";
import { summarize } from "@/server/clinic/stats";
import { describeRoutine, DISCLAIMER, json, staff, visiblePatient } from "@/server/clinic/http";

export const runtime = "nodejs";

/** GET /api/v1/patients/{id} : profile, current status, latest day and active routine */
export async function GET(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const who = staff(req);
  if (who instanceof Response) return who;
  const { id } = await params;
  const p = await visiblePatient(who, id);
  if (!p) return json({ error: "not_found" }, 404);
  const consultations = await clinic.consultations(id);
  const { days, routine: _r, ...profile } = p;
  void _r;
  return json({
    disclaimer: DISCLAIMER,
    patient: profile,
    summary: summarize(p, consultations),
    latestDay: days.at(-1) ?? null,
    routine: describeRoutine(p),
    consultations: consultations.length,
  });
}
