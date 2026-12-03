import { afterEach, describe, expect, it, vi } from "vitest";
import type { AiContext } from "@/contracts";
import { askChat, askExplain } from "./ask";
import { POST as chatRoute } from "@/app/api/ai/chat/route";
import { POST as explainRoute } from "@/app/api/ai/explain/route";

const empty: AiContext = { skin: null, decision: null, profile: null };
const chatBody = { messages: [{ role: "user" as const, content: "হ্যালো" }], context: empty };
afterEach(() => vi.unstubAllGlobals());

describe("client adapter never throws", () => {
  it("serves templates when forced offline without touching the network", async () => {
    const f = vi.fn();
    vi.stubGlobal("fetch", f);
    expect(await askChat(chatBody, { forceOffline: true })).toMatchObject({ source: "template", reason: "offline" });
    expect(f).not.toHaveBeenCalled();
  });
  it("answers red-flag symptoms locally, even when the network would fail", async () => {
    const f = vi.fn().mockRejectedValue(new Error("down"));
    vi.stubGlobal("fetch", f);
    const out = await askChat({ ...chatBody, messages: [{ role: "user", content: "আমার মুখ ফুলে যাচ্ছে" }] });
    expect(out).toMatchObject({ source: "template", reason: "red_flag" });
    expect(out.text).toContain("জরুরি");
    expect(f).not.toHaveBeenCalled();
  });
  it("falls back on network errors, non-2xx and malformed bodies", async () => {
    vi.stubGlobal("fetch", vi.fn().mockRejectedValue(new Error("down")));
    expect((await askExplain(empty)).source).toBe("template");
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue(new Response("{}", { status: 500 })));
    expect((await askExplain(empty)).source).toBe("template");
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue(Response.json({ nope: 1 })));
    expect((await askChat(chatBody)).source).toBe("template");
  });
  it("passes a valid server answer through", async () => {
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue(Response.json({ text: "উত্তর", source: "claude" })));
    expect(await askChat(chatBody)).toEqual({ text: "উত্তর", source: "claude" });
  });
});

describe("route handlers (no credentials in the test environment)", () => {
  const post = (body: unknown) => new Request("http://x/api/ai", { method: "POST", body: typeof body === "string" ? body : JSON.stringify(body) });
  it("chat: validates input and answers from templates without a key", async () => {
    delete process.env.ANTHROPIC_API_KEY;
    delete process.env.ANTHROPIC_AUTH_TOKEN;
    expect((await chatRoute(post("not json"))).status).toBe(400);
    expect((await chatRoute(post({ messages: [], context: empty }))).status).toBe(400);
    expect((await chatRoute(post({ messages: [{ role: "user", content: "x".repeat(501) }], context: empty }))).status).toBe(400);
    const res = await chatRoute(post(chatBody));
    expect(res.status).toBe(200);
    expect(await res.json()).toMatchObject({ source: "template", reason: "no_key" });
  });
  it("explain: validates input and answers from templates without a key", async () => {
    expect((await explainRoute(post({}))).status).toBe(400);
    expect(await (await explainRoute(post({ context: empty }))).json()).toMatchObject({ source: "template" });
  });
});
