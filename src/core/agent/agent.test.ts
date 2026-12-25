import { describe, expect, it } from "vitest";
import type { AgentPrefs, CoachRequest } from "@/contracts";
import { WeatherSchema } from "@/contracts";
import type { RoutinePlan } from "@/db/schema";
import personaA from "@/seeds/persona-a.json";
import { getBlock } from "@/core/routine/builder";
import { validateText } from "@/core/safety/gate";
import { mentionsRedFlag } from "@/core/safety/redFlagText";
import { buildSchedule, nextTask, toAnnounce, type ScheduleInput } from "./schedule";
import { bnTime, parseBnTime, toHHMM } from "./time";
import { dummyWeather, peakUv, uvLevel, uvWindow } from "./weather";
import { templateCoach } from "./coach-template";

const plan = personaA.routinePlan as unknown as RoutinePlan;
const prefs: AgentPrefs = { wake: "07:00", leave: "09:00", sleep: "23:00", outdoor: true };
const summer = dummyWeather("dhaka", new Date(2026, 4, 10));
const base: ScheduleInput = { plan, prefs, weather: summer, premium: true, day: "2026-05-10", nowMin: 0, doneStepIds: [], doneTaskIds: [], moved: {}, custom: [], holdActives: false };
const withStep = (blockId: string): RoutinePlan => ({ ...plan, eveningSteps: [...plan.eveningSteps, { ...plan.eveningSteps[0], id: "x1", blockId, nameBn: getBlock(blockId)!.nameBn }] });

describe("time", () => {
  it.each([["দুপুর ১টায় সানস্ক্রিন", "13:00"], ["কাল সকাল ৬টায় উঠব", "06:00"], ["সকাল সাড়ে ৭টা", "07:30"], ["রাত ১১টায় ঘুমাব", "23:00"], ["রাত ১২টায়", "00:00"], ["দুপুর ১২টায়", "12:00"], ["বিকাল পৌনে ৫টায়", "16:45"], ["21:30 এ", "21:30"]])("parses %s", (s, t) => {
    expect(toHHMM(parseBnTime(s)!)).toBe(t);
    expect(parseBnTime(s.normalize("NFD"))).toBe(parseBnTime(s));
  });
  it("refuses ambiguous or missing times", () => {
    expect(parseBnTime("৭টায় ডেকো")).toBeNull();
    expect(parseBnTime("কেমন আছ")).toBeNull();
    expect(parseBnTime("99:99")).toBeNull();
  });
  it("formats Bengali times", () => expect(bnTime(785)).toBe("দুপুর ১:০৫"));
});

describe("weather", () => {
  it("dummy weather is valid, labelled and sunny only by day", () => {
    for (let m = 0; m < 12; m++) {
      const w = WeatherSchema.parse(dummyWeather("dhaka", new Date(2026, m, 5)));
      expect(w.source).toBe("dummy");
      expect(peakUv(w).hour).toBe(12);
      expect(w.hours[2].uv).toBe(0);
    }
    expect(uvLevel(11)).toBe("extreme");
    expect(uvWindow(summer)!.from).toBeGreaterThanOrEqual(6);
  });
});

describe("schedule", () => {
  it("free plan: one reminder per routine and nothing else", () => {
    const { tasks } = buildSchedule({ ...base, premium: false });
    expect(tasks.map((t) => t.id)).toEqual(["routine:am", "routine:pm"]);
  });
  it("premium: steps in order with waits, sunscreen on 15 min before leaving even on a rushed morning", () => {
    const { tasks } = buildSchedule({ ...base, prefs: { ...prefs, leave: "07:30" } });
    const am = tasks.filter((t) => t.id.startsWith("step:am"));
    expect(am.map((t) => t.stepIds[0])).toEqual(["am-1", "am-2"]);
    expect(am[1].at - am[0].at).toBeGreaterThanOrEqual(3);
    expect(am[1].at).toBeLessThanOrEqual(7 * 60 + 15);
  });
  it("reapplies sunscreen every 2 h only while the UV index is 3 or more", () => {
    const re = buildSchedule(base).tasks.filter((t) => t.kind === "sunscreen");
    expect(re.length).toBeGreaterThanOrEqual(3);
    for (const [a, b] of re.slice(1).map((t, i) => [re[i], t])) expect(b.at - a.at).toBe(120);
    for (const t of re) expect(summer.hours[Math.floor(t.at / 60)].uv).toBeGreaterThanOrEqual(3);
    const dark = { ...summer, hours: summer.hours.map((h) => ({ ...h, uv: 1 })) };
    expect(buildSchedule({ ...base, weather: dark }).tasks.some((t) => t.kind === "sunscreen" || t.kind === "sun")).toBe(false);
  });
  it("staying in: at most one reapplication", () => {
    const t = buildSchedule({ ...base, prefs: { ...prefs, outdoor: false, leave: null } }).tasks.filter((x) => x.kind === "sunscreen");
    expect(t.length).toBe(1);
  });
  it("a bedtime after midnight keeps the evening routine late, not at noon", () => {
    const pm = buildSchedule({ ...base, premium: false, prefs: { ...prefs, sleep: "00:30" } }).tasks[1];
    expect(pm.at).toBeGreaterThan(22 * 60);
  });
  it("works without weather", () => expect(buildSchedule({ ...base, weather: null }).tasks.length).toBeGreaterThan(3));
  it("holds active ingredients when the decision engine says so, for free users too", () => {
    const p = withStep("azelaic-acid-10");
    for (const premium of [true, false]) {
      const s = buildSchedule({ ...base, premium, plan: p, holdActives: true });
      expect(s.held.map((h) => h.step.blockId)).toEqual(["azelaic-acid-10"]);
      expect(s.tasks.flatMap((t) => t.stepIds)).not.toContain("x1");
    }
    expect(buildSchedule({ ...base, plan: p }).held).toEqual([]);
  });
  it("never schedules exfoliant and salicylic acid on the same night", () => {
    let ex = 0, sa = 0;
    for (let d = 1; d <= 28; d++) {
      const day = `2026-05-${String(d).padStart(2, "0")}`;
      const e = !buildSchedule({ ...base, day, plan: withStep("gentle-exfoliant") }).held.length;
      const s = !buildSchedule({ ...base, day, plan: withStep("salicylic-acid-2-percent") }).held.length;
      expect(e && s).toBe(false);
      ex += +e; sa += +s;
    }
    expect(ex).toBe(7);
    expect(sa).toBe(14);
  });
  it("tracks status, moves tasks and announces each time once", () => {
    const at = buildSchedule({ ...base, premium: false }).tasks[0].at;
    const run = (o: Partial<ScheduleInput>) => buildSchedule({ ...base, premium: false, ...o }).tasks[0];
    expect(run({ nowMin: at - 1 }).status).toBe("upcoming");
    expect(run({ nowMin: at }).status).toBe("due");
    expect(run({ nowMin: at + 500 }).status).toBe("missed");
    expect(run({ nowMin: at, doneStepIds: ["am-1", "am-2"] }).status).toBe("done");
    expect(run({ nowMin: at, moved: { "routine:am": at + 15 } }).status).toBe("upcoming");
    const due = [run({ nowMin: at })];
    expect(nextTask(due)?.id).toBe("routine:am");
    expect(toAnnounce(due, []).length).toBe(1);
    expect(toAnnounce(due, [`routine:am@${at}`]).length).toBe(0);
  });
});

describe("rule-based coach", () => {
  const req = (message: string | null): CoachRequest => ({ message, context: { skin: null, decision: null, profile: null }, weather: summer, prefs, tasks: [{ id: "a", time: "07:10", title: "মৃদু ক্লিনজার", status: "upcoming" }], now: "07:00" });
  it("turns Bengali commands into actions", () => {
    expect(templateCoach(req("দুপুর ১টায় সানস্ক্রিন মনে করিয়ে দাও")).actions).toEqual([{ type: "add_reminder", time: "13:00", text: "সানস্ক্রিন লাগান" }]);
    expect(templateCoach(req("কাল সকাল ৬টায় উঠব")).actions).toEqual([{ type: "set_wake", time: "06:00" }]);
    expect(templateCoach(req("রাত ১১টায় ঘুমাব")).actions).toEqual([{ type: "set_sleep", time: "23:00" }]);
    expect(templateCoach(req("আজ বাসায় থাকব")).actions[0]).toEqual({ type: "set_leave", time: null });
    expect(templateCoach(req("হ্যালো")).actions).toEqual([]);
  });
  it("its own text passes the safety gate", () => {
    for (const m of [null, "হ্যালো", "দুপুর ১টায় সানস্ক্রিন মনে করিয়ে দাও"]) expect(validateText(templateCoach(req(m)).text)).toEqual({ pass: true });
  });
});

it("safety checks catch both encodings of ড়/য়", () => {
  expect(validateText("এতে স্টের\u09dfেড আছে").pass).toBe(false);
  expect(validateText("এতে স্টের\u09af\u09bcেড আছে").pass).toBe(false);
  expect(mentionsRedFlag("দাগ দ্রুত ছ\u09dcিয়ে যাচ্ছে")).toBe(true);
  expect(mentionsRedFlag("দাগ দ্রুত ছড\u09bcিয়ে যাচ্ছে")).toBe(true);
});
