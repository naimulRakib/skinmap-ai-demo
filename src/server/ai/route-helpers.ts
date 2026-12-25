import type { z } from "zod";
import { AI_CONFIG } from "@/lib/constants";
import { demoMode, sessionUser } from "@/server/account/session";
import { getLimiter } from "./index";

/** Outside the demo every paid AI call belongs to an account; the app falls back to its own rules without one. */
export function admitAi(req: Request): Response | null {
  const user = sessionUser(req);
  if (!user && !demoMode()) return Response.json({ error: "unauthorized" }, { status: 401 });
  const key = user?.id ?? (req.headers.get("x-forwarded-for")?.split(",")[0].trim() || "local");
  return getLimiter().take(key) ? null : Response.json({ error: "rate_limited" }, { status: 429 });
}

/** Shared request handling for /api/ai/*: size cap, JSON parse, rate limit, schema validation. */
export async function parseAiRequest<S extends z.ZodType>(
  req: Request,
  schema: S,
): Promise<{ ok: true; data: z.infer<S> } | { ok: false; res: Response }> {
  const len = Number(req.headers.get("content-length") ?? 0);
  if (len > AI_CONFIG.MAX_REQUEST_BODY_BYTES) return { ok: false, res: Response.json({ error: "too_large" }, { status: 413 }) };

  const denied = admitAi(req);
  if (denied) return { ok: false, res: denied };

  let json: unknown;
  try {
    json = await req.json();
  } catch {
    return { ok: false, res: Response.json({ error: "bad_request" }, { status: 400 }) };
  }
  const parsed = schema.safeParse(json);
  if (!parsed.success) return { ok: false, res: Response.json({ error: "bad_request" }, { status: 400 }) };
  return { ok: true, data: parsed.data };
}
