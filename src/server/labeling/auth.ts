import type { SessionUser } from "@/contracts";
import { sameOrigin, sessionUser } from "@/server/account/session";

/** Real faces are behind this: a personal account whose BMDC number an admin has checked. The demo expert only gets the drawn samples. */
export function expertOf(req: Request): SessionUser | null {
  if (req.method !== "GET" && !sameOrigin(req)) return null;
  const u = sessionUser(req);
  return u && (u.role === "expert" || u.role === "admin") ? u : null;
}
export const unauthorized = () => Response.json({ error: "unauthorized" }, { status: 401 });
