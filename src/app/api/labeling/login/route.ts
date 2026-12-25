import { z } from "zod";
import { createRateLimiter } from "@/server/ai/ratelimit";
import { login, unauthorized } from "@/server/labeling/auth";

export const runtime = "nodejs";
const limiter = createRateLimiter({ limit: 10, windowMs: 10 * 60_000 }); // code guessing
const Body = z.object({ name: z.string().trim().min(2).max(40), code: z.string().min(1).max(100) });

export async function POST(req: Request) {
  if (!limiter.take("login")) return Response.json({ error: "rate_limited" }, { status: 429 });
  const b = Body.safeParse(await req.json().catch(() => null));
  if (!b.success) return Response.json({ error: "bad_request" }, { status: 400 });
  const cookie = await login(b.data.name, b.data.code);
  return cookie ? Response.json({ ok: true }, { headers: { "set-cookie": cookie } }) : unauthorized();
}
