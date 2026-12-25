import { clinic } from "@/server/clinic/store";
import { cohortStats } from "@/server/clinic/stats";
import { authorize, DISCLAIMER, json } from "@/server/clinic/http";

export const runtime = "nodejs";

/** GET /api/v1/stats : cohort statistics */
export async function GET(req: Request) {
  const denied = authorize(req);
  if (denied) return denied;
  const [patients, consultations] = await Promise.all([clinic.patients(), clinic.consultations()]);
  return json({ disclaimer: DISCLAIMER, stats: cohortStats(patients, consultations) });
}
