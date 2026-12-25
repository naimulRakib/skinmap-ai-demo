import { ShareRequestSchema } from "@/contracts";
import { demoMode, sameOrigin, sessionUser } from "@/server/account/session";
import { emitReviewNeeded } from "@/server/automation/events";
import { clinic } from "@/server/clinic/store";
import { json, rateLimited, readBody, validKey } from "@/server/clinic/http";
import { summarize } from "@/server/clinic/stats";

export const runtime = "nodejs";

/** A signed-in person shares under their own account. Without an account only the demo can share, and only demo staff-visible data. */
function owner(req: Request): { id: string | null } | Response {
  if (validKey(req.headers.get("x-api-key")) && demoMode()) return { id: null };
  if (!sameOrigin(req)) return json({ error: "forbidden" }, 403);
  const u = sessionUser(req);
  if (u?.role === "user") return { id: u.id };
  return demoMode() ? { id: null } : json({ error: "unauthorized" }, 401);
}

/** POST /api/v1/share : the patient app shares a consented snapshot (numbers only, never images) */
export async function POST(req: Request) {
  const who = owner(req);
  if (who instanceof Response) return who;
  const limited = rateLimited(req);
  if (limited) return limited;
  const body = await readBody(req, ShareRequestSchema);
  if (!body.ok) return body.res;
  const p = await clinic.share(body.data, who.id);
  const summary = summarize(p, await clinic.consultations(p.id));
  void emitReviewNeeded(summary);
  return json({ patientId: p.id, summary }, 201);
}

/** DELETE /api/v1/share : the user stops sharing; only the device that shared knows the shareId */
export async function DELETE(req: Request) {
  const who = owner(req);
  if (who instanceof Response) return who;
  const limited = rateLimited(req);
  if (limited) return limited;
  const body = await readBody(req, ShareRequestSchema.pick({ shareId: true }));
  if (!body.ok) return body.res;
  return json({ deleted: await clinic.unshare(body.data.shareId, who.id) });
}
