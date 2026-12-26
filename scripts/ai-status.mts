/** Is Gemini ready? Asks Google about the model with your key (free, sends nothing else). npm run ai:status */
import { existsSync } from "node:fs";
for (const f of [".env.local", ".env"]) if (existsSync(f)) process.loadEnvFile(f);
const key = process.env.GEMINI_API_KEY || process.env.GOOGLE_API_KEY, model = process.env.GEMINI_MODEL || "gemini-3.8-flash";
const say = (s: string) => console.log(`Gemini: ${s}`);
if (process.env.DEMO_FORCE_OFFLINE === "true") say("off (DEMO_FORCE_OFFLINE=true)");
else if (!key) say("off, the app answers from its own rules. Put GEMINI_API_KEY=... in .env.local");
else try {
  const r = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/${model}`, { headers: { "x-goog-api-key": key }, signal: AbortSignal.timeout(8000) });
  if (r.ok) say(`ready, ${model}. Face photos: ${process.env.GEMINI_PAID === "true" ? "on" : "off (needs billing on the key and GEMINI_PAID=true)"}`);
  else say(`NOT working (${r.status}): ${((await r.json().catch(() => null)) as { error?: { message?: string } } | null)?.error?.message ?? "no details"}`);
} catch { say("no connection to Google, the app answers from its own rules"); }
