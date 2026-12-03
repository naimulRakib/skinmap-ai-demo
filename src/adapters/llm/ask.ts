import { AiResponseSchema, type AiContext, type AiResponse, type ChatRequest } from "@/contracts";
import { templateChat, templateExplain } from "@/core/fusion/explain-template";
import { mentionsRedFlag, RED_FLAG_REPLY } from "@/core/safety/redFlagText";
import templates from "@/content/bn/templates.json";

/**
 * Client for /api/ai/*. It never throws: if the server is unreachable, returns something invalid, or the
 * demo is forced offline, the same deterministic Bengali templates the server uses are served locally.
 */
async function post(path: string, body: unknown, local: () => string, forceOffline?: boolean): Promise<AiResponse> {
  const offline = (): AiResponse => ({ text: local(), source: "template", reason: "offline" });
  if (forceOffline) return offline();
  try {
    const res = await fetch(path, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(body) });
    if (!res.ok) return offline();
    const parsed = AiResponseSchema.safeParse(await res.json());
    return parsed.success ? parsed.data : offline();
  } catch {
    return offline();
  }
}

export function askChat(req: ChatRequest, opts: { forceOffline?: boolean } = {}): Promise<AiResponse> {
  // emergency advice is local and immediate: no network, no model
  const last = req.messages[req.messages.length - 1];
  if (last?.role === "user" && mentionsRedFlag(last.content)) {
    return Promise.resolve({ text: RED_FLAG_REPLY, source: "template", reason: "red_flag" });
  }
  return post("/api/ai/chat", req, () => templateChat(req.context, templates.chat.fallback), opts.forceOffline);
}

export function askExplain(context: AiContext, opts: { forceOffline?: boolean } = {}): Promise<AiResponse> {
  return post("/api/ai/explain", { context }, () => templateExplain(context), opts.forceOffline);
}
