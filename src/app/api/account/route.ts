import { checkPassword, clearedCookie, reply, requireUser, type UserRow } from "@/server/account/session";
import { createRateLimiter } from "@/server/ai/ratelimit";
import { clinic } from "@/server/clinic/store";
import { one, run } from "@/server/db";

export const runtime = "nodejs";
const limiter = createRateLimiter({ limit: 8, windowMs: 10 * 60_000 });

/**
 * DELETE /api/account : removes a user, their saved data, devices, sessions and clinic record. Payment rows stay for the
 * accounts, without the person. Staff accounts are blocked by the admin instead, because their reviews must stay traceable.
 */
export async function DELETE(req: Request) {
  const u = requireUser(req, "user");
  if (u instanceof Response) return u;
  if (!limiter.take(u.id)) return reply({ error: "rate_limited" }, 429);
  const { password } = (await req.json().catch(() => ({}))) as { password?: unknown };
  const ok = await checkPassword(typeof password === "string" ? password.slice(0, 200) : "", one<UserRow>("SELECT * FROM users WHERE id = ?", u.id)?.pass_hash);
  if (!ok) return reply({ error: "wrong" }, 401);
  await clinic.forgetOwner(u.id);
  run("DELETE FROM users WHERE id = ?", u.id);
  return reply({ ok: true }, 200, { "set-cookie": clearedCookie() });
}
