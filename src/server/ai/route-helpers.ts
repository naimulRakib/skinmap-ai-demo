import type { z } from "zod";
import { AI_CONFIG } from "@/lib/constants";
import { getLimiter } from "./index";

/** Shared request handling for /api/ai/*: size cap, JSON parse, rate limit, schema validation. */
export async function parseAiRequest<S extends z.ZodType>(
  req: Request,
  schema: S,
): Promise<{ ok: true; data: z.infer<S> } | { ok: false; res: Response }> {
  const len = Number(req.headers.get("content-length") ?? 0);
  if (len > AI_CONFIG.MAX_REQUEST_BODY_BYTES) return { ok: false, res: Response.json({ error: "too_large" }, { status: 413 }) };

  const key = req.headers.get("x-forwarded-for")?.split(",")[0].trim() || "local";
  if (!getLimiter().take(key)) return { ok: false, res: Response.json({ error: "rate_limited" }, { status: 429 }) };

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
