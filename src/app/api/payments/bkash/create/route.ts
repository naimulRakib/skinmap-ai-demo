import { createRateLimiter } from "@/server/ai/ratelimit";
import { reply, requireUser } from "@/server/account/session";
import { bkashReady, createPayment } from "@/server/payments/bkash";

export const runtime = "nodejs";
const limiter = createRateLimiter({ limit: 6, windowMs: 10 * 60_000 });

export async function POST(req: Request) {
  const u = requireUser(req, "user");
  if (u instanceof Response) return u;
  if (!bkashReady()) return reply({ error: "not_configured" }, 503);
  if (!limiter.take(u.id)) return reply({ error: "rate_limited" }, 429);
  try {
    return reply({ url: await createPayment(u.id) }, 201);
  } catch (e) {
    console.error("[bkash]", e instanceof Error ? e.message : "error");
    return reply({ error: "provider" }, 502);
  }
}
