import { clinic } from "@/server/clinic/store";
import { symptomIndex } from "@/server/clinic/stats";
import { authorize, DISCLAIMER, json } from "@/server/clinic/http";

export const runtime = "nodejs";

/** GET /api/v1/patients/{id}/timeline?days=30 : day-by-day records, oldest first, with the symptom index */
export async function GET(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const denied = authorize(req);
  if (denied) return denied;
  const { id } = await params;
  const n = Number(new URL(req.url).searchParams.get("days") ?? 30);
  if (!Number.isInteger(n) || n < 1 || n > 90) return json({ error: "bad_request", detail: "days must be an integer 1..90" }, 400);
  const p = await clinic.patient(id);
  if (!p) return json({ error: "not_found" }, 404);
  const days = p.days.slice(-n).map((d) => ({ ...d, symptomIndex: symptomIndex(d) }));
  return json({ disclaimer: DISCLAIMER, patientId: id, synthetic: p.synthetic, days });
}
