import type { GoogleGenAI } from "@google/genai";
import { demoMode } from "@/server/account/session";
import { createCoach } from "./coach";
import { createDoctorAi } from "./doctor";
import { createGemini, DEFAULT_FAST_MODEL, DEFAULT_MODEL } from "./gemini";
import { createPhotoAi } from "./photo";
import { createRateLimiter } from "./ratelimit";
import { createAiService } from "./service";

const model = () => process.env.GEMINI_MODEL || DEFAULT_MODEL;
const apiKey = () => (process.env.DEMO_FORCE_OFFLINE === "true" ? "" : process.env.GEMINI_API_KEY || process.env.GOOGLE_API_KEY || "");
/** The key belongs to a project with billing on. Google may then not use the content to improve its products. */
const paid = () => process.env.GEMINI_PAID === "true";

/**
 * What Google's terms allow with this key (https://ai.google.dev/gemini-api/terms):
 *  - no personal information on a free key: real users' words need a paid one, the demo's sample people do not
 *  - a face is personal even in the demo, so photos always need a paid key
 *  - no clinical practice: the doctor's brief uses Gemini for the demo only, real patients get the fixed rules
 */
export const aiAccess = () => ({ text: !!apiKey() && (paid() || demoMode()), photo: !!apiKey() && paid(), clinic: !!apiKey() && demoMode() });

const made = new Map<string, unknown>();
/** One instance per feature, made again when the settings change. */
function once<T>(name: string, allowed: boolean, make: (client: GoogleGenAI | null) => T): T {
  const key = `${name}|${allowed}|${apiKey()}|${model()}`;
  if (!made.has(key)) made.set(key, make(allowed ? createGemini(apiKey()) : null));
  return made.get(key) as T;
}

export const getAiService = () => once("chat", aiAccess().text, (client) => createAiService({ client, chatModel: model(), explainModel: process.env.GEMINI_FAST_MODEL || DEFAULT_FAST_MODEL }));
/** Premium day agent (rule-based without a key). */
export const getCoach = () => once("coach", aiAccess().text, (client) => createCoach({ client, model: model() }));
/** Decision support for the doctor portal. */
export const getDoctorAi = () => once("doctor", aiAccess().clinic, (client) => createDoctorAi({ client, model: model() }));
/** Cloud photo analysis (summary of the local model's numbers when photos may not be sent). */
export const getPhotoAi = () => once("photo", aiAccess().photo, (client) => createPhotoAi({ client, model: model(), closed: apiKey() ? "unpaid" : "no_key" }));

let limiter: ReturnType<typeof createRateLimiter> | null = null;
export function getLimiter() {
  limiter ??= createRateLimiter({ limit: Number(process.env.AI_RATE_LIMIT_PER_10MIN) || 20, windowMs: 10 * 60 * 1000 });
  return limiter;
}
