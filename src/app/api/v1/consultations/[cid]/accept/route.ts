import { clinic } from "@/server/clinic/store";
import { json, mayActAsPatient } from "@/server/clinic/http";

export const runtime = "nodejs";

/** POST /api/v1/consultations/{cid}/accept : the patient accepted the doctor's plan in the app */
export async function POST(req: Request, { params }: { params: Promise<{ cid: string }> }) {
  const { cid } = await params;
  const found = await clinic.consultation(cid);
  const c = found && (await mayActAsPatient(req, found.patientId)) ? await clinic.markAccepted(cid) : null;
  return c ? json({ consultation: c }) : json({ error: "not_found" }, 404);
}
