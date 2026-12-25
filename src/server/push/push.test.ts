import { beforeEach, expect, it, vi } from "vitest";
import { dummyWeather } from "@/core/agent/weather";
import { createUser, startSession } from "@/server/account/session";
import { sampleState } from "@/server/account/fixtures";
import { POST as subscribe } from "@/app/api/push/subscribe/route";
import { all, run } from "@/server/db";
import { sendReminders } from "./reminders";
import { allowedEndpoint, vapidPublicKey, type PushMessage, type Sub } from "./send";

const T0 = Date.UTC(2026, 11, 25) - 6 * 3_600_000; // midnight in Dhaka
const at = (h: number, m = 0) => T0 + (h * 60 + m) * 60_000;
const weather = async (c: string) => dummyWeather(c, new Date(T0));
let n = 0;
function person(state = sampleState(), premiumUntil = 0) {
  const u = createUser({ login: `u${++n}@x.com`, name: "x", passHash: "none", role: "user", status: "active" })!;
  run("UPDATE users SET premium_until = ? WHERE id = ?", premiumUntil, u.id);
  run("INSERT INTO user_state VALUES (?,1,?,0)", u.id, JSON.stringify(state));
  run("INSERT INTO push_subs VALUES (?,?,?,?,0)", `https://fcm.googleapis.com/${n}`, u.id, "p", "a");
  return u;
}
beforeEach(() => { run("DELETE FROM users"); });
const recorder = (answer: "ok" | "gone" | "failed" = "ok") => { const got: PushMessage[] = []; return { got, send: vi.fn(async (_s: Sub, m: PushMessage) => { got.push(m); return answer; }) }; };

it("free: one reminder for the morning routine in Bangladesh time, once, even after a restart", async () => {
  person();
  const r = recorder();
  await sendReminders(at(6, 50), r.send, weather);
  expect(r.got).toHaveLength(0);
  for (const m of [10, 11, 12]) await sendReminders(at(7, m), r.send, weather);
  expect(r.got).toHaveLength(1);
  expect(r.got[0].title).toBe("সকালের রুটিন");
});

it("does not remind about finished steps, or what is hours old", async () => {
  const s = sampleState();
  s.ticks["2026-12-25"] = ["am-gentle-cleanser", "am-gel-moisturizer", "am-sunscreen"];
  person(s);
  person(); // server was down all morning
  const r = recorder();
  await sendReminders(at(8, 30), r.send, weather);
  expect(r.got).toHaveLength(0);
});

it("premium: single steps and own reminders; the held active ingredient is never announced", async () => {
  const s = sampleState();
  s.agent.custom = [{ id: "c1", time: "13:00", text: "পানি পান করুন" }];
  person(s, at(24));
  s.hold = true;
  person(s, at(24));
  const held = `https://fcm.googleapis.com/${n}`;
  const r = recorder();
  for (let h = 6; h < 24; h++) for (const m of [0, 10, 20, 30, 40, 50]) await sendReminders(at(h, m), r.send, weather);
  const text = r.got.map((x) => `${x.title} ${x.body}`);
  expect(text.filter((t) => t.includes("পানি পান করুন"))).toHaveLength(2);
  expect(text.some((t) => t.includes("সানস্ক্রিন"))).toBe(true);
  const active = r.send.mock.calls.filter(([, m]) => `${m.title} ${m.body}`.includes("স্যালিসিলিক")).map(([sub]) => sub.endpoint);
  expect(active).toHaveLength(1); // 25 Dec is not a rest night, so the first person gets it
  expect(active).not.toContain(held);
});

it("respects the switch, forgets dead browsers, survives a broken record", async () => {
  const off = sampleState();
  off.agent.notifications = false;
  person(off);
  const broken = person();
  run("UPDATE user_state SET data = '{}' WHERE user_id = ?", broken.id);
  person();
  const err = vi.spyOn(console, "error").mockImplementation(() => {});
  const r = recorder("gone");
  await sendReminders(at(7, 10), r.send, weather);
  err.mockRestore();
  expect(r.got).toHaveLength(1);
  expect(all("SELECT * FROM push_subs")).toHaveLength(2);
});

it("only accepts the browsers' own push services", async () => {
  expect(allowedEndpoint("https://fcm.googleapis.com/fcm/send/abc")).toBe(true);
  expect(allowedEndpoint("https://updates.push.services.mozilla.com/wpush/v2/x")).toBe(true);
  for (const bad of ["http://fcm.googleapis.com/x", "https://localhost/x", "https://fcm.googleapis.com.evil.com/x", "https://169.254.169.254/", "https://fcm.googleapis.com:8443/x", "x"]) expect(allowedEndpoint(bad)).toBe(false);
  const u = createUser({ login: "sub@x.com", name: "x", passHash: "none", role: "user", status: "active" })!;
  const post = (endpoint: string) => subscribe(new Request("http://x", { method: "POST", headers: { cookie: startSession(u).split(";")[0], "sec-fetch-site": "same-origin" }, body: JSON.stringify({ endpoint, keys: { p256dh: "a".repeat(87), auth: "b".repeat(22) } }) }));
  expect((await post("https://127.0.0.1/x")).status).toBe(400);
  expect((await post("https://fcm.googleapis.com/x")).status).toBe(201);
  expect(vapidPublicKey()).toBe(vapidPublicKey());
});
