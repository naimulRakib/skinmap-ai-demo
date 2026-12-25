import { LoginSchema } from "@/contracts";
import { createRateLimiter } from "@/server/ai/ratelimit";
import { checkPassword, reply, sameOrigin, startSession, toUser, type UserRow } from "@/server/account/session";
import { one } from "@/server/db";

export const runtime = "nodejs";
const perLogin = createRateLimiter({ limit: 8, windowMs: 10 * 60_000 }); // password guessing on one account
const overall = createRateLimiter({ limit: 300, windowMs: 10 * 60_000 }); // hashing is deliberately slow

export async function POST(req: Request) {
  if (!sameOrigin(req)) return reply({ error: "forbidden" }, 403);
  const b = LoginSchema.safeParse(await req.json().catch(() => null));
  if (!b.success) return reply({ error: "wrong" }, 401);
  if (!perLogin.take(b.data.login) || !overall.take("all")) return reply({ error: "rate_limited" }, 429);
  const u = one<UserRow>("SELECT * FROM users WHERE login = ?", b.data.login);
  if (!(await checkPassword(b.data.password, u?.pass_hash)) || !u) return reply({ error: "wrong" }, 401);
  if (u.status !== "active") return reply({ error: u.status }, 403); // told only to someone who knows the password
  return reply({ user: toUser(u) }, 200, { "set-cookie": startSession(u) });
}
