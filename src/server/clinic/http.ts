import { createHash, timingSafeEqual } from "node:crypto";
import type { z } from "zod";
import { getBlock } from "@/core/routine/builder";
import type { Patient } from "@/contracts";
import { demoMode, sameOrigin, sessionUser } from "@/server/account/session";
import { createRateLimiter } from "@/server/ai/ratelimit";
import { clinic } from "./store";

export const DISCLAIMER =
  "SkinMap demo API. Patients marked synthetic are generated; live patients shared a consented snapshot (numbers only, no photos). Wellness indicators, not a diagnosis.";

const DEMO_KEY = "demo-clinic-key";
/** Without a key of its own the clinic API has the well-known demo key, which only works in demo mode. */
export const apiKey = () => process.env.CLINIC_API_KEY || (demoMode() ? DEMO_KEY : null);
/** A key you chose yourself opens real records; the published demo key never does. */
export const keyViewer = (): Viewer => ({ real: !!process.env.CLINIC_API_KEY && process.env.CLINIC_API_KEY !== DEMO_KEY, name: null });
export function validKey(given: string | null | undefined): boolean {
  const real = apiKey();
  const h = (v: string) => createHash("sha256").update(v).digest();
  return !!real && !!given && timingSafeEqual(h(given), h(real));
}

export function json(body: unknown, status = 200): Response {
  return Response.json(body, { status, headers: { "cache-control": "no-store" } });
}

export interface Viewer {
  /** may see real people who shared. False = demo account or demo key: synthetic patients and demo personas only */
  real: boolean;
  name: string | null;
}

/** Clinic staff: a signed-in doctor or admin in the portal, or a program with the clinic API key. */
export function staff(req: Request): Viewer | Response {
  if (validKey(req.headers.get("x-api-key"))) return keyViewer();
  const u = sessionUser(req);
  if (!u) return json({ error: "unauthorized", hint: "sign in as a doctor, or send the header x-api-key (see /bn/doctor/api)" }, 401);
  if (u.role !== "doctor" && u.role !== "admin") return json({ error: "forbidden" }, 403);
  if (req.method !== "GET" && !sameOrigin(req)) return json({ error: "forbidden" }, 403);
  return { real: !u.demo, name: u.name };
}
export const canSee = (v: Viewer, p: Patient) => v.real || p.synthetic || !!p.demo;

/** The patients and consultations this viewer may see. */
export async function visible(v: Viewer) {
  const patients = (await clinic.patients()).filter((p) => canSee(v, p));
  const ids = new Set(patients.map((p) => p.id));
  return { patients, consultations: (await clinic.consultations()).filter((c) => ids.has(c.patientId)) };
}
/** One record opened by staff. A real or demo person who shared can see who did (sample patients cannot). */
export async function visiblePatient(v: Viewer, id: string): Promise<Patient | null> {
  const p = await clinic.patient(id);
  if (!p || !canSee(v, p)) return null;
  if (p.live) clinic.noteView(id, v.name ?? "ক্লিনিকের প্রোগ্রাম");
  return p;
}

/** The patient app reading or accepting its own advice: the owner, or in demo mode a demo persona's record. */
export async function mayActAsPatient(req: Request, patientId: string): Promise<boolean> {
  if (validKey(req.headers.get("x-api-key"))) {
    const p = await clinic.patient(patientId);
    return !!p && canSee(keyViewer(), p);
  }
  if (!sameOrigin(req)) return false;
  const u = sessionUser(req);
  if (u && (await clinic.isOwner(patientId, u.id))) return true;
  return demoMode() && !!(await clinic.patient(patientId))?.demo;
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
