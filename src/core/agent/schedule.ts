import type { AgentPrefs, Weather } from "@/contracts";
import type { RoutinePlan, RoutineStep } from "@/db/schema";
import { getBlock } from "@/core/routine/builder";
import { peakUv, uvLevel, UV_BN, uvWindow } from "./weather";
import { bnTime, toMin } from "./time";

/**
 * The agent's day plan. Pure and deterministic: WHAT to use comes from the approved routine, WHEN comes from the
 * user's day, the forecast and simple usage rules. Gemini can only move times / add reminders (see applyAction).
 * Free = one reminder per routine. Premium = one per step, plus sun and heat tasks from the weather.
 * Safety rules (pausing active ingredients, not using acids every night) apply to everyone.
 */

export type TaskKind = "routine" | "step" | "sunscreen" | "sun" | "heat" | "checkin" | "custom";
export type TaskStatus = "done" | "upcoming" | "due" | "missed";

export interface AgentTask {
  id: string;
  kind: TaskKind;
  /** minutes from local midnight */
  at: number;
  title: string;
  body: string;
  /** routine steps this task completes */
  stepIds: string[];
  status: TaskStatus;
}
export interface HeldStep { step: RoutineStep; reason: string }
export interface DaySchedule { tasks: AgentTask[]; held: HeldStep[] }

export interface CustomReminder { id: string; time: string; text: string }

export interface ScheduleInput {
  plan: RoutinePlan;
  prefs: AgentPrefs;
  weather: Weather | null;
  premium: boolean;
  /** local calendar day, YYYY-MM-DD */
  day: string;
  nowMin: number;
  doneStepIds: string[];
  doneTaskIds: string[];
  /** task id -> new time (snoozed or moved) */
  moved: Record<string, number>;
  custom: CustomReminder[];
  /** the decision engine asked to simplify or pause: active ingredients are held back */
  holdActives: boolean;
}

const STEP_MIN = 2;
const WAIT_AFTER: Record<string, number> = { cleanse: 1, treat: 2, hydrate: 2, protect: 0 };
/** a sunscreen needs about 15 minutes before going out */
const LEAVE_BUFFER = 15;
const REAPPLY_MIN = 120;
const GRACE = { routine: 120, other: 60 };

const dayIndex = (day: string) => {
  const [y, m, d] = day.split("-").map(Number);
  return Math.floor(Date.UTC(y, m - 1, d) / 86_400_000);
};

/** Usage frequency from the routine blocks: exfoliant 2 nights a week, salicylic acid every other night, never both. */
export function restNight(blockId: string, day: string): boolean {
  const i = dayIndex(day);
  if (blockId === "gentle-exfoliant") return i % 4 !== 1;
  if (blockId === "salicylic-acid-2-percent") return i % 2 !== 0;
  return false;
}

export function buildSchedule(i: ScheduleInput): DaySchedule {
  const { prefs, weather, premium } = i;
  const held: HeldStep[] = [];
  const active = (steps: RoutineStep[]) =>
    steps.filter((step) => {
      const cat = getBlock(step.blockId)?.category;
      const reason =
        i.holdActives && cat === "treat" ? "ত্বক এখন সংবেদনশীল, তাই এই ধাপ আপাতত বন্ধ রাখুন।"
        : restNight(step.blockId, i.day) ? "আজ এই উপাদানের বিরতির দিন।"
        : null;
      if (reason) held.push({ step, reason });
      return !reason;
    });
  const morning = active(i.plan.morningSteps);
  const evening = active(i.plan.eveningSteps);

  const wake = toMin(prefs.wake);
  const bed = toMin(prefs.sleep);
  const sleep = bed < 12 * 60 ? 1439 : Math.max(bed, 18 * 60); // after midnight: plan up to the end of the day
  const leave = prefs.leave && toMin(prefs.leave) > wake ? toMin(prefs.leave) : null;
  const out: Omit<AgentTask, "status">[] = [];

  /** lays the steps out one after another with their waiting times; returns when the last one is done */
  const layOut = (steps: RoutineStep[], start: number) => {
    let t = start;
    return steps.map((step) => {
      const at = t;
      t += STEP_MIN + (WAIT_AFTER[getBlock(step.blockId)?.category ?? "treat"] ?? 1);
      return { step, at };
    });
  };
  const span = (steps: RoutineStep[]) => layOut(steps, 0).reduce((_, s) => s.at + STEP_MIN, 0);

  const amStart = Math.max(wake, leave === null ? wake + 10 : Math.min(wake + 10, leave - LEAVE_BUFFER - span(morning)));
  const pmStart = Math.max(17 * 60, sleep - 60);

  for (const [period, steps, start] of [["am", morning, amStart], ["pm", evening, pmStart]] as const) {
    if (!steps.length) continue;
    if (premium) {
      for (const { step, at } of layOut(steps, start)) {
        const b = getBlock(step.blockId);
        out.push({ id: `step:${step.id}`, kind: "step", at, title: step.nameBn, body: b ? `${b.amountBn}। অপেক্ষা: ${b.waitBn}।` : step.whyBn, stepIds: [step.id] });
      }
    } else {
      out.push({
        id: `routine:${period}`, kind: "routine", at: start, stepIds: steps.map((s) => s.id),
        title: period === "am" ? "সকালের রুটিন" : "রাতের রুটিন", body: steps.map((s) => s.nameBn).join(" → "),
      });
    }
  }

  if (premium) {
    const sunStep = morning.find((s) => getBlock(s.blockId)?.category === "protect");
    const win = weather ? uvWindow(weather, 3) : null;
    if (weather && win) {
      const first = sunStep ? (out.find((t) => t.stepIds.includes(sunStep.id))?.at ?? wake) : null;
      const uvAt = (min: number) => weather.hours[Math.floor(min / 60)].uv;
      if (first !== null) {
        const why = (at: number) => `UV ${uvAt(at).toLocaleString("bn-BD", { maximumFractionDigits: 0 })} (${UV_BN[uvLevel(uvAt(at))]})। দুই আঙুল পরিমাণ আবার লাগান।`;
        if (prefs.outdoor) {
          for (let t = first + REAPPLY_MIN; t < win.to * 60; t += REAPPLY_MIN) {
            if (t >= win.from * 60) out.push({ id: `sunscreen:${t}`, kind: "sunscreen", at: t, title: "সানস্ক্রিন আবার লাগান", body: why(t), stepIds: [] });
          }
        } else if (first + REAPPLY_MIN < 13 * 60 && win.from <= 13 && win.to > 13) {
          out.push({ id: "sunscreen:indoor", kind: "sunscreen", at: 13 * 60, title: "সানস্ক্রিন আবার লাগান", body: `${why(13 * 60)} বাইরে বা জানালার পাশে না থাকলে বাদ দিতে পারেন।`, stepIds: [] });
        }
      }
      const strong = uvWindow(weather, 8);
      if (strong) {
        out.push({
          id: "sun:peak", kind: "sun", at: Math.max(wake, strong.from * 60 - 15), title: "কড়া রোদ আসছে", stepIds: [],
          body: `${bnTime(strong.from * 60)} থেকে ${bnTime(Math.min(1439, strong.to * 60))} পর্যন্ত UV খুব বেশি (সর্বোচ্চ ${Math.round(peakUv(weather).uv).toLocaleString("bn-BD")})। ছায়ায় থাকুন, ছাতা বা টুপি নিন।`,
        });
      }
    }
    if (weather && prefs.outdoor && weather.hours[14].tempC >= 32) {
      out.push({ id: "heat:rinse", kind: "heat", at: 16 * 60, title: "ঘাম পরিষ্কার করুন", body: "গরমে ঘাম জমে লোমকূপ বন্ধ হতে পারে। পানি দিয়ে আলতো করে ধুয়ে নিন, ঘষবেন না।", stepIds: [] });
    }
    for (const c of i.custom) out.push({ id: `custom:${c.id}`, kind: "custom", at: toMin(c.time), title: c.text, body: "আপনার নিজের রিমাইন্ডার", stepIds: [] });
    out.push({ id: "checkin", kind: "checkin", at: Math.min(1430, sleep - 20), title: "আজকের চেক-ইন", body: "ত্বক আজ কেমন ছিল জানান, এজেন্ট কালকের পরিকল্পনা ঠিক করবে।", stepIds: [] });
  }

  const done = new Set(i.doneStepIds), doneT = new Set(i.doneTaskIds);
  const tasks = out
    .map((t): AgentTask => {
      const at = i.moved[t.id] ?? t.at;
      const isDone = t.stepIds.length ? t.stepIds.every((s) => done.has(s)) : doneT.has(t.id);
      const grace = t.kind === "routine" || t.kind === "step" ? GRACE.routine : GRACE.other;
      const status: TaskStatus = isDone ? "done" : i.nowMin < at ? "upcoming" : i.nowMin <= at + grace ? "due" : "missed";
      return { ...t, at, status };
    })
    .sort((a, b) => a.at - b.at);
  return { tasks, held };
}

/** What to show next: something due now, otherwise the next upcoming task. */
export const nextTask = (tasks: AgentTask[]) => tasks.find((t) => t.status === "due") ?? tasks.find((t) => t.status === "upcoming") ?? null;

/** Due tasks that have not been announced at their current time yet. */
export const toAnnounce = (tasks: AgentTask[], notified: string[]) => tasks.filter((t) => t.status === "due" && !notified.includes(`${t.id}@${t.at}`));
