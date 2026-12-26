import { vi } from "vitest";
import { createGemini } from "./gemini";

export interface SentBody { model: string; store: boolean; system_instruction: string; input: { type: string; content: { type: string; text?: string; data?: string }[] }[]; [k: string]: unknown }

/** For tests: the real Google SDK with a fake network. `reply` gives the model's text, a whole answer, or throws. */
export function fakeGemini(reply: (n: number) => string | { status?: string; text?: string; http?: number }) {
  const sent: SentBody[] = [];
  const net = vi.fn(async (url: RequestInfo | URL, init?: RequestInit) => {
    const req = new Request(url, init);
    sent.push(await req.json());
    const r = reply(sent.length - 1), o = typeof r === "string" ? { text: r } : r;
    if (o.http) return Response.json({ error: { code: o.http, message: "no", status: "X" } }, { status: o.http });
    return Response.json({ id: "i", object: "interaction", status: o.status ?? "completed", model: sent.at(-1)!.model, steps: o.text ? [{ type: "model_output", content: [{ type: "text", text: o.text }] }] : [] });
  });
  return { client: createGemini("test-key", net as unknown as typeof fetch), sent, net };
}
