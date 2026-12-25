import { clearedCookie, endSession, reply, sameOrigin } from "@/server/account/session";
import { run } from "@/server/db";
import { sessionUser } from "@/server/account/session";

export const runtime = "nodejs";

/** Body {endpoint?}: this device's push subscription, removed so the next person on it gets no reminders. */
export async function POST(req: Request) {
  if (!sameOrigin(req)) return reply({ error: "forbidden" }, 403);
  const { endpoint } = (await req.json().catch(() => ({}))) as { endpoint?: unknown };
  const u = sessionUser(req);
  if (u && typeof endpoint === "string") run("DELETE FROM push_subs WHERE endpoint = ? AND user_id = ?", endpoint, u.id);
  endSession(req);
  return reply({ ok: true }, 200, { "set-cookie": clearedCookie() });
}
