import Anthropic from "@anthropic-ai/sdk";
import { z } from "zod";
import type { AiResponse } from "@/contracts";

type Reason = NonNullable<AiResponse["reason"]>;
export type Structured<T> = { ok: true; data: T; model: string } | { ok: false; reason: Reason };

/** JSON Schema for output_config.format. The schema must not use length limits (unsupported there). */
export function outputSchema(s: z.ZodType): Record<string, unknown> {
  const j = z.toJSONSchema(s) as Record<string, unknown>;
  delete j.$schema;
  return j;
}

/** One structured-output call. Never throws: every failure maps to a reason so the caller can use its local fallback. */
export async function callStructured<T>(client: Anthropic, o: {
  model: string;
  system: string;
  content: Anthropic.Beta.BetaContentBlockParam[];
  schema: z.ZodType<T>;
  jsonSchema: Record<string, unknown>;
  effort: "low" | "medium";
  timeoutMs: number;
}): Promise<Structured<T>> {
  try {
    const res = await client.beta.messages.create(
      {
        model: o.model,
        max_tokens: 16000,
        betas: ["server-side-fallback-2026-07-01"],
        fallbacks: "default",
        system: o.system,
        messages: [{ role: "user", content: o.content }],
        output_config: { effort: o.effort, format: { type: "json_schema", schema: o.jsonSchema } },
      },
      { timeout: o.timeoutMs, maxRetries: 1 },
    );
    if (res.stop_reason === "refusal") return { ok: false, reason: "refusal" };
    if (res.stop_reason !== "end_turn") return { ok: false, reason: "error" }; // truncated or schema_enforcement_failed
    const text = res.content.map((b) => (b.type === "text" ? b.text : "")).join("");
    const parsed = o.schema.safeParse(JSON.parse(text));
    return parsed.success ? { ok: true, data: parsed.data, model: res.model } : { ok: false, reason: "error" };
  } catch (e) {
    if (e instanceof Anthropic.RateLimitError) return { ok: false, reason: "rate_limited" };
    if (e instanceof Anthropic.APIConnectionError) return { ok: false, reason: "offline" };
    if (e instanceof Anthropic.APIError) console.error("[ai] Claude request failed:", e.status, e.message);
    return { ok: false, reason: "error" };
  }
}
