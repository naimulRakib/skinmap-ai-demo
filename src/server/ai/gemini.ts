import { GoogleGenAI } from "@google/genai";
import { z } from "zod";
import type { AiResponse } from "@/contracts";

type Reason = NonNullable<AiResponse["reason"]>;
type Fail = { ok: false; reason: Reason };
export type Structured<T> = { ok: true; data: T; model: string } | Fail;

export const DEFAULT_MODEL = "gemini-3.8-flash";
export const DEFAULT_FAST_MODEL = "gemini-3.5-flash-lite";

export const createGemini = (apiKey: string, fetcher?: typeof fetch) => new GoogleGenAI({ apiKey, ...(fetcher ? { httpOptions: { fetch: fetcher } } : {}) });

/** JSON Schema for response_format. Length limits are ignored there, so the zod schema checks the answer again. */
export function outputSchema(s: z.ZodType): Record<string, unknown> {
  const j = z.toJSONSchema(s) as Record<string, unknown>;
  delete j.$schema;
  return j;
}

export interface GeminiCall {
  model: string;
  system: string;
  /** text and images of one user turn, or a whole conversation */
  turns: { role: "user" | "assistant"; text: string; jpegBase64?: string }[];
  thinking: "minimal" | "low" | "medium";
  timeoutMs: number;
  jsonSchema?: Record<string, unknown>;
}

/** The only place that talks to Google. Never throws: every failure maps to a reason so the caller can use its local answer. */
export async function callGemini(client: GoogleGenAI, o: GeminiCall): Promise<{ ok: true; text: string; model: string } | Fail> {
  try {
    const res = await client.interactions.create({
      model: o.model,
      store: false, // the API keeps conversations by default; health questions must not stay there
      system_instruction: o.system,
      input: o.turns.map((t) => t.role === "assistant"
        ? { type: "model_output" as const, content: [{ type: "text" as const, text: t.text }] }
        : { type: "user_input" as const, content: [...(t.jpegBase64 ? [{ type: "image" as const, data: t.jpegBase64, mime_type: "image/jpeg" as const }] : []), { type: "text" as const, text: t.text }] }),
      generation_config: { thinking_level: o.thinking, max_output_tokens: 8000 },
      ...(o.jsonSchema ? { response_format: { type: "text" as const, mime_type: "application/json" as const, schema: o.jsonSchema } } : {}),
    }, { timeout: o.timeoutMs, maxRetries: 1 });
    if (res.status !== "completed") return { ok: false, reason: "error" }; // cut off, or stopped by a filter
    const text = (res.output_text ?? "").trim();
    return text ? { ok: true, text, model: String(res.model ?? o.model) } : { ok: false, reason: "refusal" }; // finished without words: blocked
  } catch (e) {
    const status = (e as { status?: number }).status;
    if (status === 429) return { ok: false, reason: "rate_limited" };
    if (status === undefined) return { ok: false, reason: "offline" };
    console.error("[ai] Gemini request failed:", status, e instanceof Error ? e.message.slice(0, 300) : "");
    return { ok: false, reason: "error" };
  }
}

export async function callStructured<T>(client: GoogleGenAI, o: GeminiCall & { schema: z.ZodType<T>; jsonSchema: Record<string, unknown> }): Promise<Structured<T>> {
  const r = await callGemini(client, o);
  if (!r.ok) return r;
  let json: unknown;
  try { json = JSON.parse(r.text); } catch { return { ok: false, reason: "error" }; }
  const parsed = o.schema.safeParse(json);
  return parsed.success ? { ok: true, data: parsed.data, model: r.model } : { ok: false, reason: "error" };
}
