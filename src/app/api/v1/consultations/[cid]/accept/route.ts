import { clinic } from "@/server/clinic/store";
import { authorize, json } from "@/server/clinic/http";

export const runtime = "nodejs";

/** POST /api/v1/consultations/{cid}/accept : the patient accepted the doctor's plan in the app */
export async function POST(req: Request, { params }: { params: Promise<{ cid: string }> }) {
  const denied = authorize(req);
  if (denied) return denied;
  const { cid } = await params;
  const c = await clinic.markAccepted(cid);
  return c ? json({ consultation: c }) : json({ error: "not_found" }, 404);
}
