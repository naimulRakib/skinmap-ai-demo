import Anthropic from "@anthropic-ai/sdk";
import type { AiResponse, ChatRequest, ExplainRequest } from "@/contracts";
import { templateChat, templateExplain } from "@/core/fusion/explain-template";
import { validateText } from "@/core/safety/gate";
import { mentionsRedFlag, RED_FLAG_REPLY } from "@/core/safety/redFlagText";
import { AI_CONFIG } from "@/lib/constants";
import templates from "@/content/bn/templates.json";
import { renderContext, SYSTEM_RULES } from "./prompt";

export interface AiDeps {
  /** null = no credentials configured: everything answers from templates */
  client: Anthropic | null;
  chatModel: string;
  explainModel: string;
}

type Reason = NonNullable<AiResponse["reason"]>;

interface Result {
  stop_reason: string | null;
  model?: string;
  content: Array<{ type: string; text?: string }>;
}
interface CallOpts {
  model: string;
  system: string;
  context: string;
  messages: Array<{ role: "user" | "assistant"; content: string }>;
  maxTokens: number;
  /** server-side refusal fallback; supported on Sonnet 5.5, not on Haiku 5.5 */
  fallbacks: boolean;
}

export function createAiService(deps: AiDeps) {
  const template = (text: string, reason: Reason): AiResponse => ({ text, source: "template", reason });

  async function call(o: CallOpts): Promise<Result> {
    const client = deps.client!;
    const body = {
      model: o.model,
      max_tokens: o.maxTokens,
      // stable rules first, volatile context second (keeps the rules prefix identical across requests)
      system: [
        { type: "text" as const, text: o.system },
        { type: "text" as const, text: o.context },
      ],
      messages: o.messages,
      // chat/explain need little reasoning; effort is the only depth control on these models
      output_config: { effort: "low" as const },
    };
    const reqOpts = { timeout: AI_CONFIG.CHAT_FIRST_TOKEN_TIMEOUT_MS, maxRetries: 1 };
    const res = o.fallbacks
      ? await client.beta.messages.create({ ...body, betas: ["server-side-fallback-2026-07-01"], fallbacks: "default" }, reqOpts)
      : await client.messages.create(body, reqOpts);
    return res as unknown as Result;
  }

  /** One model turn + safety gate, with a single corrective retry. Returns text or the reason it failed. */
  async function generate(o: CallOpts): Promise<{ text: string; model?: string } | { reason: Reason }> {
    try {
      let res = await call(o);
      for (let attempt = 0; attempt < 2; attempt++) {
        if (res.stop_reason === "refusal") return { reason: "refusal" };
        const text = res.content.filter((b) => b.type === "text").map((b) => b.text ?? "").join("").trim();
        const gate = validateText(text);
        if (gate.pass) return { text, model: res.model ?? o.model };
        if (attempt === 1) return { reason: "gate_failed" };
        res = await call({
          ...o,
          messages: [
            ...o.messages,
            { role: "assistant", content: text || "(empty)" },
            { role: "user", content: `Your reply failed an automatic safety check (${gate.reason}). Rewrite it in Bengali only, under 350 characters, with no absolute claims and no medicine names.` },
          ],
        });
      }
      return { reason: "gate_failed" };
    } catch (e) {
      if (e instanceof Anthropic.RateLimitError) return { reason: "rate_limited" };
      if (e instanceof Anthropic.APIConnectionError) return { reason: "offline" };
      return { reason: "error" };
    }
  }

  return {
    async chat(req: ChatRequest): Promise<AiResponse> {
      const fallbackText = templates.chat.fallback;
      const last = req.messages[req.messages.length - 1];
      if (last.role !== "user") return template(fallbackText, "error");
      // checked before any model call, so safety advice never depends on the API
      if (mentionsRedFlag(last.content)) return template(RED_FLAG_REPLY, "red_flag");
      if (!deps.client) return template(templateChat(req.context, fallbackText), "no_key");

      const out = await generate({
        model: deps.chatModel,
        system: SYSTEM_RULES,
        context: renderContext(req.context),
        messages: req.messages,
        maxTokens: 4000,
        fallbacks: true,
      });
      return "text" in out
        ? { text: out.text, source: "claude", model: out.model }
        : template(templateChat(req.context, fallbackText), out.reason);
    },

    async explain(req: ExplainRequest): Promise<AiResponse> {
      if (!deps.client) return template(templateExplain(req.context), "no_key");
      const out = await generate({
        model: deps.explainModel,
        system: SYSTEM_RULES,
        context: renderContext(req.context),
        messages: [{ role: "user", content: "Explain my current skin state to me in simple Bengali and give one or two practical tips." }],
        maxTokens: 2000,
        fallbacks: false,
      });
      return "text" in out
        ? { text: out.text, source: "claude", model: out.model }
        : template(templateExplain(req.context), out.reason);
    },
  };
}
export type AiService = ReturnType<typeof createAiService>;
