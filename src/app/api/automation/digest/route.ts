import { morningDigest } from "@/server/automation/digest";
import { authorize, json } from "@/server/clinic/http";

export const runtime = "nodejs";

/** GET /api/automation/digest : the doctor's morning message (patient ids and links, no names) */
export async function GET(req: Request) {
  return authorize(req) ?? json(await morningDigest());
}
