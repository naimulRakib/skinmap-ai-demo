import { z } from "zod";
import { SkinStateSchema } from "./skin-state.ts";

/**
 * Request/response shapes for /api/ai/*. The context is assembled in the browser (the app's data lives
 * there) from VALIDATED numbers and enums only. The only free text that reaches the model is the
 * user's own question, a short profile concern, and prior chat turns, all length-capped.
 */

export const DECISION_STATES = [
  "GREEN_KEEP", "AMBER_UNCERTAIN", "AMBER_CONSISTENCY", "AMBER_STABLE", "CORAL_REVIEW", "CORAL_REFER",
] as const;

export const AiContextSchema = z.object({
  skin: SkinStateSchema.nullable(),
  decision: z
    .object({
      state: z.enum(DECISION_STATES),
      /** i18n keys such as "decision.reasons.barrierStress" (not user text) */
      reasons: z.array(z.string().max(80)).max(6),
      routineChange: z.enum(["none", "simplify", "pause"]),
    })
    .nullable(),
  profile: z
    .object({
      skinTendency: z.enum(["oily", "dry", "combination", "normal", "unknown"]),
      mainConcern: z.string().max(60).nullable(),
    })
    .nullable(),
});
export type AiContext = z.infer<typeof AiContextSchema>;

export const ChatMessageSchema = z.object({
  role: z.enum(["user", "assistant"]),
  content: z.string().min(1).max(500),
});

export const ChatRequestSchema = z.object({
  /** last turn must be the user's */
  messages: z.array(ChatMessageSchema).min(1).max(12),
  context: AiContextSchema,
});
export type ChatRequest = z.infer<typeof ChatRequestSchema>;

export const ExplainRequestSchema = z.object({ context: AiContextSchema });
export type ExplainRequest = z.infer<typeof ExplainRequestSchema>;

export const AI_FALLBACK_REASONS = [
  "no_key", "unpaid", "offline", "red_flag", "refusal", "gate_failed", "rate_limited", "error",
] as const;

export const AiResponseSchema = z.object({
  text: z.string().min(1),
  /** "gemini" = model text that passed the safety gate; "template" = deterministic local text */
  source: z.enum(["gemini", "template"]),
  reason: z.enum(AI_FALLBACK_REASONS).optional(),
  model: z.string().optional(),
});
export type AiResponse = z.infer<typeof AiResponseSchema>;
