import type { GoogleGenAI } from "@google/genai";
import type { AiContext, AiResponse, ChatRequest, ExplainRequest } from "@/contracts";
import { templateChat, templateExplain } from "@/core/fusion/explain-template";
import { validateText } from "@/core/safety/gate";
import { mentionsRedFlag, RED_FLAG_REPLY } from "@/core/safety/redFlagText";
import { AI_CONFIG } from "@/lib/constants";
import templates from "@/content/bn/templates.json";
import { callGemini } from "./gemini";
import { renderContext, SYSTEM_RULES } from "./prompt";

export interface AiDeps {
  /** null = no key, or not allowed with this key: everything answers from templates */
  client: GoogleGenAI | null;
  chatModel: string;
  explainModel: string;
}

type Reason = NonNullable<AiResponse["reason"]>;

interface Ask {
  model: string;
  context: AiContext;
  messages: ChatRequest["messages"];
  thinking: "minimal" | "low";
}

export function createAiService(deps: AiDeps) {
  const template = (text: string, reason: Reason): AiResponse => ({ text, source: "template", reason });

  /** One model turn + safety gate, with a single corrective retry. Returns text or the reason it failed. */
  async function generate(o: Ask): Promise<{ text: string; model: string } | { reason: Reason }> {
    const turns = o.messages.map((m) => ({ role: m.role, text: m.content }));
    for (let attempt = 0; attempt < 2; attempt++) {
      // stable rules first, volatile context second (keeps the start identical across requests)
      const r = await callGemini(deps.client!, { model: o.model, system: `${SYSTEM_RULES}\n\n${renderContext(o.context)}`, turns, thinking: o.thinking, timeoutMs: AI_CONFIG.CHAT_FIRST_TOKEN_TIMEOUT_MS });
      if (!r.ok) return { reason: r.reason };
      const gate = validateText(r.text);
      if (gate.pass) return { text: r.text, model: r.model };
      turns.push(
        { role: "assistant", text: r.text },
        { role: "user", text: `Your reply failed an automatic safety check (${gate.reason}). Rewrite it in Bengali only, under 350 characters, with no absolute claims and no medicine names.` },
      );
    }
    return { reason: "gate_failed" };
  }

  return {
    async chat(req: ChatRequest): Promise<AiResponse> {
      const fallbackText = templates.chat.fallback;
      const last = req.messages[req.messages.length - 1];
      if (last.role !== "user") return template(fallbackText, "error");
      // checked before any model call, so safety advice never depends on the API
      if (mentionsRedFlag(last.content)) return template(RED_FLAG_REPLY, "red_flag");
      if (!deps.client) return template(templateChat(req.context, fallbackText), "no_key");

      const out = await generate({ model: deps.chatModel, context: req.context, messages: req.messages, thinking: "low" });
      return "text" in out
        ? { text: out.text, source: "gemini", model: out.model }
        : template(templateChat(req.context, fallbackText), out.reason);
    },

    async explain(req: ExplainRequest): Promise<AiResponse> {
      if (!deps.client) return template(templateExplain(req.context), "no_key");
      const out = await generate({ model: deps.explainModel, context: req.context, messages: [{ role: "user", content: "Explain my current skin state to me in simple Bengali and give one or two practical tips." }], thinking: "minimal" });
      return "text" in out
        ? { text: out.text, source: "gemini", model: out.model }
        : template(templateExplain(req.context), out.reason);
    },
  };
}
export type AiService = ReturnType<typeof createAiService>;
