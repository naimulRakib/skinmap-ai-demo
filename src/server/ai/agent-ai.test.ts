import Anthropic from "@anthropic-ai/sdk";
import { describe, expect, it, vi } from "vitest";
import type { CoachRequest, VisionResult } from "@/contracts";
import cached from "@/seeds/vision-cached.json";
import { dummyWeather } from "@/core/agent/weather";
import { getWeather, clearWeatherCache } from "@/server/weather/service";
import { POST as photoRoute } from "@/app/api/ai/photo/route";
import { createCoach } from "./coach";
import { createPhotoAi } from "./photo";

const req = (message: string | null): CoachRequest => ({
  message, context: { skin: null, decision: null, profile: null }, weather: dummyWeather("dhaka", new Date(2026, 4, 1)),
  prefs: { wake: "07:00", leave: null, sleep: "23:00", outdoor: false }, tasks: [{ id: "step:am-1", time: "07:10", title: "ক্লিনজার", status: "due" }], now: "07:12",
});
const act = (o: object) => ({ time: null, outdoor: null, taskId: null, text: null, ...o });
function fake(json: unknown, stop = "end_turn") {
  const create = vi.fn(async (body: Record<string, unknown>) => { void body; return { stop_reason: stop, model: "m", content: [{ type: "text", text: typeof json === "string" ? json : JSON.stringify(json) }] }; });
  return { create, client: { beta: { messages: { create } } } as unknown as Anthropic };
}
const live = { ...(cached as unknown as VisionResult), mode: "live" as const };

describe("coach", () => {
  it("returns Claude's text and validated actions", async () => {
    const f = fake({ messageBn: "ঠিক আছে, সকাল ছয়টা ধরে সাজালাম।", actions: [act({ type: "set_wake", time: "06:00" })] });
    const r = await createCoach({ client: f.client })(req("সকাল ৬টায় উঠব"));
    expect(r).toMatchObject({ source: "claude", actions: [{ type: "set_wake", time: "06:00" }] });
    expect(JSON.stringify(f.create.mock.calls[0][0].output_config)).not.toMatch(/maxLength|minLength|maxItems|pattern/);
  });
  it.each([
    ["invented task", act({ type: "move_task", taskId: "nope", time: "10:00" })],
    ["bad time", act({ type: "set_wake", time: "25:00" })],
    ["banned reminder", act({ type: "add_reminder", time: "10:00", text: "স্টেরয়েড লাগান" })],
  ])("rejects the whole reply on %s", async (_, a) => {
    const r = await createCoach({ client: fake({ messageBn: "করে দিলাম, চিন্তা নেই।", actions: [a] }).client })(req("সকাল ৬টায় উঠব"));
    expect(r).toMatchObject({ source: "template", reason: "gate_failed", actions: [{ type: "set_wake", time: "06:00" }] });
  });
  it("falls back on refusal, schema failure and junk", async () => {
    for (const [body, stop, reason] of [["", "refusal", "refusal"], ["", "schema_enforcement_failed", "error"], ["{", "end_turn", "error"]] as const)
      expect((await createCoach({ client: fake(body, stop).client })(req(null))).reason).toBe(reason);
  });
  it("answers red flags without calling the model", async () => {
    const f = fake({});
    expect((await createCoach({ client: f.client })(req("আমার মুখ ফুলে যাচ্ছে"))).reason).toBe("red_flag");
    expect(f.create).not.toHaveBeenCalled();
  });
});

describe("photo analysis", () => {
  const out = { usable: true, summaryBn: "গালে কয়েকটি ছোট ব্রণ দেখা যাচ্ছে।", findings: [{ type: "acne", region: "leftCheek", severity: "mild", confidence: "medium", noteBn: "ছোট দানা দেখা যাচ্ছে।" }, { type: "acne", region: "chin", severity: "mild", confidence: "low", noteBn: "this is English" }], tipsBn: ["মৃদু ক্লিনজার ব্যবহার করুন।", "স্টেরয়েড লাগান।"], seeDermatologist: false };
  it("filters every text through the safety gate", async () => {
    const r = await createPhotoAi({ client: fake(out).client })("AAAA", live);
    expect(r.source).toBe("claude");
    expect(r.findings.length).toBe(1);
    expect(r.tipsBn).toEqual(["মৃদু ক্লিনজার ব্যবহার করুন।"]);
  });
  it("never passes another photo's cached numbers to Claude, and labels them locally", async () => {
    const f = fake(out);
    await createPhotoAi({ client: f.client })("AAAA", { ...live, mode: "cached" });
    expect(JSON.stringify(f.create.mock.calls[0][0].messages)).toContain("LOCAL MODEL: not available");
    const local = await createPhotoAi({ client: null })("AAAA", { ...live, mode: "cached" });
    expect(local).toMatchObject({ source: "local", reason: "no_key" });
    expect(local.summaryBn).toContain("আপনার ছবির নয়");
  });
  it("route refuses without explicit consent", async () => {
    const send = (consent?: string, first = 0xff) => {
      const f = new FormData();
      f.set("image", new File([new Uint8Array([first, 0xd8, 0xff])], "a.jpg"));
      f.set("vision", JSON.stringify(cached));
      if (consent) f.set("consent", consent);
      return photoRoute(new Request("http://x/api/ai/photo", { method: "POST", body: f }));
    };
    expect((await send()).status).toBe(403);
    expect((await send("cloud-photo-v1", 0)).status).toBe(400);
    expect((await send("cloud-photo-v1")).status).toBe(200);
  });
});

describe("weather service", () => {
  it("uses labelled dummy data when the forecast fails or is malformed", async () => {
    clearWeatherCache();
    const bad = [async () => { throw new Error("x"); }, async () => new Response("{}"), async () => new Response("", { status: 500 })];
    for (const f of bad) expect((await getWeather("sylhet", f as unknown as typeof fetch)).source).toBe("dummy");
  });
});
