import { DECISION_STATES } from "@/contracts";
import { summarize, triageOrder } from "@/server/clinic/stats";
import { DISCLAIMER, json, staff, visible } from "@/server/clinic/http";

export const runtime = "nodejs";

/** GET /api/v1/patients?status=CORAL_REVIEW&live=true : triage-ordered patient summaries */
export async function GET(req: Request) {
  const who = staff(req);
  if (who instanceof Response) return who;
  const url = new URL(req.url);
  const status = url.searchParams.get("status");
  if (status && !(DECISION_STATES as readonly string[]).includes(status)) return json({ error: "bad_request", detail: `status must be one of ${DECISION_STATES.join(", ")}` }, 400);
  const live = url.searchParams.get("live");
  const { patients, consultations } = await visible(who);
  let list = patients.map((p) => summarize(p, consultations)).sort(triageOrder);
  if (status) list = list.filter((p) => p.status === status);
  if (live === "true") list = list.filter((p) => p.live);
  return json({ disclaimer: DISCLAIMER, count: list.length, patients: list });
}
