import { morningDigest } from "@/server/automation/digest";
import { json, staff } from "@/server/clinic/http";

export const runtime = "nodejs";

/** GET /api/automation/digest : the doctor's morning message (patient ids and links, no names) */
export async function GET(req: Request) {
  const who = staff(req);
  return who instanceof Response ? who : json(await morningDigest(who));
}
