import { cohortStats } from "@/server/clinic/stats";
import { DISCLAIMER, json, staff, visible } from "@/server/clinic/http";

export const runtime = "nodejs";

/** GET /api/v1/stats : cohort statistics */
export async function GET(req: Request) {
  const who = staff(req);
  if (who instanceof Response) return who;
  const { patients, consultations } = await visible(who);
  return json({ disclaimer: DISCLAIMER, stats: cohortStats(patients, consultations) });
}
