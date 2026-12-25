import { PasswordChangeSchema } from "@/contracts";
import { createRateLimiter } from "@/server/ai/ratelimit";
import { checkPassword, hashPassword, reply, requireUser, startSession, type UserRow } from "@/server/account/session";
import { one, run } from "@/server/db";

export const runtime = "nodejs";
const limiter = createRateLimiter({ limit: 8, windowMs: 10 * 60_000 });

/** Changes the password and signs out every other device. */
export async function POST(req: Request) {
  const u = requireUser(req);
  if (u instanceof Response) return u;
  if (!limiter.take(u.id)) return reply({ error: "rate_limited" }, 429);
  const b = PasswordChangeSchema.safeParse(await req.json().catch(() => null));
  if (!b.success) return reply({ error: "bad_request" }, 400);
  if (!(await checkPassword(b.data.current, one<UserRow>("SELECT * FROM users WHERE id = ?", u.id)?.pass_hash))) return reply({ error: "wrong" }, 401);
  run("UPDATE users SET pass_hash = ? WHERE id = ?", await hashPassword(b.data.next), u.id);
  run("DELETE FROM sessions WHERE user_id = ?", u.id);
  return reply({ ok: true }, 200, { "set-cookie": startSession(u) });
}
