import type { z } from "zod";
import { getBlock } from "@/core/routine/builder";
import type { Patient } from "@/contracts";
import { createRateLimiter } from "@/server/ai/ratelimit";

export const DISCLAIMER =
  "SkinMap demo API. Patients marked synthetic are generated; live patients shared a consented snapshot (numbers only, no photos). Wellness indicators, not a diagnosis.";

export const apiKey = () => process.env.CLINIC_API_KEY || "demo-clinic-key";

export function json(body: unknown, status = 200): Response {
  return Response.json(body, { status, headers: { "cache-control": "no-store" } });
}

/**
 * Demo-grade auth: external clients send `x-api-key`; the doctor portal and the patient app (same origin, in the
 * browser) are allowed through on the browser's `Sec-Fetch-Site: same-origin` header. Not production security.
 */
export function authorize(req: Request): Response | null {
  if (req.headers.get("x-api-key") === apiKey()) return null;
  if (req.headers.get("sec-fetch-site") === "same-origin") return null;
  return json({ error: "unauthorized", hint: "send the header x-api-key (see /bn/doctor/api)" }, 401);
}

const limiter = createRateLimiter({ limit: 60, windowMs: 60_000 });
export function rateLimited(req: Request): Response | null {
  const key = req.headers.get("x-forwarded-for")?.split(",")[0].trim() || "local";
  return limiter.take(key) ? null : json({ error: "rate_limited" }, 429);
}

export async function readBody<S extends z.ZodType>(req: Request, schema: S, maxBytes = 300_000): Promise<{ ok: true; data: z.infer<S> } | { ok: false; res: Response }> {
  if (Number(req.headers.get("content-length") ?? 0) > maxBytes) return { ok: false, res: json({ error: "too_large" }, 413) };
  let raw: unknown;
  try {
    raw = await req.json();
  } catch {
    return { ok: false, res: json({ error: "bad_request", detail: "body must be JSON" }, 400) };
  }
  const parsed = schema.safeParse(raw);
  if (!parsed.success) {
    return { ok: false, res: json({ error: "bad_request", issues: parsed.error.issues.slice(0, 5).map((i) => ({ path: i.path.join("."), message: i.message })) }, 400) };
  }
  return { ok: true, data: parsed.data };
}

/** Routine steps with their human-readable block details, for API consumers and the portal. */
export function describeRoutine(p: Patient) {
  return {
    changedAt: p.routine.changedAt,
    steps: p.routine.steps.map((s) => {
      const b = getBlock(s.blockId);
      return { ...s, nameEn: b?.nameEn ?? s.blockId, nameBn: b?.nameBn ?? s.blockId, category: b?.category ?? "treat" };
    }),
  };
}
