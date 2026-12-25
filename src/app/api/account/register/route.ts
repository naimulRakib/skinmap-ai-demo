import { RegisterSchema } from "@/contracts";
import { createRateLimiter } from "@/server/ai/ratelimit";
import { createUser, hashPassword, reply, sameOrigin, startSession, toUser } from "@/server/account/session";

export const runtime = "nodejs";
const limiter = createRateLimiter({ limit: 30, windowMs: 10 * 60_000 });

/** Users get in at once. Doctors and experts wait until an admin has checked their BMDC number. */
export async function POST(req: Request) {
  if (!sameOrigin(req)) return reply({ error: "forbidden" }, 403);
  if (!limiter.take("register")) return reply({ error: "rate_limited" }, 429);
  const b = RegisterSchema.safeParse(await req.json().catch(() => null));
  if (!b.success) return reply({ error: "bad_request", fields: b.error.issues.map((i) => i.path.join(".")) }, 400);
  const { login, name, password, role, license } = b.data;
  const u = createUser({ login, name, passHash: await hashPassword(password), role, license, status: role === "user" ? "active" : "pending" });
  if (!u) return reply({ error: "taken" }, 409);
  return u.status === "pending" ? reply({ pending: true }, 201) : reply({ user: toUser(u) }, 201, { "set-cookie": startSession(u) });
}
