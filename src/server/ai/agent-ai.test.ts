import { describe, expect, it } from "vitest";
import type { CoachRequest, VisionResult } from "@/contracts";
import { CLOUD_PHOTO_CONSENT } from "@/lib/constants";
import cached from "@/seeds/vision-cached.json";
import { dummyWeather } from "@/core/agent/weather";
import { getWeather, clearWeatherCache } from "@/server/weather/service";
import { POST as photoRoute } from "@/app/api/ai/photo/route";
import { createCoach } from "./coach";
import { fakeGemini } from "./fake-gemini";
import { createPhotoAi } from "./photo";

const req = (message: string | null): CoachRequest => ({
  message, context: { skin: null, decision: null, profile: null }, weather: dummyWeather("dhaka", new Date(2026, 4, 1)),
  prefs: { wake: "07:00", leave: null, sleep: "23:00", outdoor: false }, tasks: [{ id: "step:am-1", time: "07:10", title: "ক্লিনজার", status: "due" }], now: "07:12",
});
const act = (o: object) => ({ time: null, outdoor: null, taskId: null, text: null, ...o });
const fake = (json: unknown) => fakeGemini(() => (typeof json === "string" ? json : JSON.stringify(json)));
const live = { ...(cached as unknown as VisionResult), mode: "live" as const };

describe("coach", () => {
  it("returns Gemini's text and validated actions", async () => {
    const f = fake({ messageBn: "ঠিক আছে, সকাল ছয়টা ধরে সাজালাম।", actions: [act({ type: "set_wake", time: "06:00" })] });
    const r = await createCoach({ client: f.client })(req("সকাল ৬টায় উঠব"));
    expect(r).toMatchObject({ source: "gemini", actions: [{ type: "set_wake", time: "06:00" }] });
    expect(f.sent[0].response_format).toMatchObject({ type: "text", mime_type: "application/json", schema: { type: "object" } });
  });
  it.each([
    ["invented task", act({ type: "move_task", taskId: "nope", time: "10:00" })],
    ["bad time", act({ type: "set_wake", time: "25:00" })],
    ["banned reminder", act({ type: "add_reminder", time: "10:00", text: "স্টেরয়েড লাগান" })],
  ])("rejects the whole reply on %s", async (_, a) => {
    const r = await createCoach({ client: fake({ messageBn: "করে দিলাম, চিন্তা নেই।", actions: [a] }).client })(req("সকাল ৬টায় উঠব"));
    expect(r).toMatchObject({ source: "template", reason: "gate_failed", actions: [{ type: "set_wake", time: "06:00" }] });
  });
  it("falls back on an empty answer and on junk", async () => {
    expect((await createCoach({ client: fake("").client })(req(null))).reason).toBe("refusal");
    for (const junk of ["{", "{}"]) expect((await createCoach({ client: fake(junk).client })(req(null))).reason).toBe("error");
  });
  it("answers red flags without calling the model", async () => {
    const f = fake({});
    expect((await createCoach({ client: f.client })(req("আমার মুখ ফুলে যাচ্ছে"))).reason).toBe("red_flag");
    expect(f.net).not.toHaveBeenCalled();
  });
});

describe("photo analysis", () => {
  const out = { usable: true, summaryBn: "গালে কয়েকটি ছোট ব্রণ দেখা যাচ্ছে।", findings: [{ type: "acne", region: "leftCheek", severity: "mild", confidence: "medium", noteBn: "ছোট দানা দেখা যাচ্ছে।" }, { type: "acne", region: "chin", severity: "mild", confidence: "low", noteBn: "this is English" }], tipsBn: ["মৃদু ক্লিনজার ব্যবহার করুন।", "স্টেরয়েড লাগান।"], seeDermatologist: false };
  it("filters every text through the safety gate", async () => {
    const r = await createPhotoAi({ client: fake(out).client })("AAAA", live);
    expect(r.source).toBe("gemini");
    expect(r.findings.length).toBe(1);
    expect(r.tipsBn).toEqual(["মৃদু ক্লিনজার ব্যবহার করুন।"]);
  });
  it("never passes another photo's cached numbers to Gemini, and labels them locally", async () => {
    const f = fake(out);
    await createPhotoAi({ client: f.client })("AAAA", { ...live, mode: "cached" });
    expect(JSON.stringify(f.sent[0].input)).toContain("LOCAL MODEL: not available");
    expect(f.sent[0].input[0].content[0]).toEqual({ type: "image", data: "AAAA", mime_type: "image/jpeg" });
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
    expect((await send(CLOUD_PHOTO_CONSENT, 0)).status).toBe(400);
    expect((await send(CLOUD_PHOTO_CONSENT)).status).toBe(200);
  });
});

describe("weather service", () => {
  it("uses labelled dummy data when the forecast fails or is malformed", async () => {
    clearWeatherCache();
    const bad = [async () => { throw new Error("x"); }, async () => new Response("{}"), async () => new Response("", { status: 500 })];
    for (const f of bad) expect((await getWeather("sylhet", f as unknown as typeof fetch)).source).toBe("dummy");
  });
});
