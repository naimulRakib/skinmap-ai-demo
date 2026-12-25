import type { DailyRecord, Patient } from "@/contracts";
import { computeDays, isoDay, type RawDay } from "./days";

/**
 * Deterministic SYNTHETIC cohort for the doctor portal and API. Every patient is flagged `synthetic: true`.
 * Each archetype is a clinical story a judge can follow; the daily statuses come from the app's real decision engine.
 * Probe value ranges follow services/device-sim scenarios (pH ~4.7-6.3, TEWL 6-30 g/m2/h, hydration 25-60 AU).
 */

type Vals = Record<string, number>;
interface Archetype {
  id: string;
  displayName: string;
  age: number;
  sex: "F" | "M";
  cityId: string;
  skinTendency: Patient["skinTendency"];
  mainConcern: string;
  days: number;
  routine: { morning: string[]; evening: string[] };
  routineAgeDays: number;
  /** probability that each planned step is done, at progress t (0 = first day, 1 = today) */
  adherence: (t: number) => number;
  checkinProb: number;
  irritation: (t: number, r: () => number) => number;
  sensorProb: number;
  sensor: (t: number) => Vals; // hydration, ph, tewl, erythema, sebum
  scanEvery: number;
  scan: (t: number) => Vals; // acne, redness, ita
  events?: { daysAgo: number; redFlags: DailyRecord["redFlags"]; irritation: number; note: string }[];
}

const lerp = (a: number, b: number, t: number) => a + (b - a) * t;
const late = (t: number, from: number) => Math.max(0, (t - from) / (1 - from)); // 0 until `from`, then 0..1

const ARCHETYPES: Archetype[] = [
  {
    id: "p-rahim", displayName: "Rahim U.", age: 24, sex: "M", cityId: "dhaka", skinTendency: "oily",
    mainConcern: "Acne on both cheeks", days: 30, routineAgeDays: 30,
    routine: { morning: ["gentle-cleanser", "niacinamide", "gel-moisturizer", "sunscreen"], evening: ["gentle-cleanser", "salicylic-acid-2-percent", "moisturizer"] },
    adherence: (t) => lerp(0.8, 0.95, t), checkinProb: 0.95,
    irritation: (t, r) => (t < 0.2 && r() < 0.3 ? 1 : 0),
    sensorProb: 0.8, sensor: (t) => ({ hydration: lerp(46, 55, t), ph: lerp(5.6, 5.0, t), tewl: lerp(15, 9, t), erythema: lerp(15, 8, t), sebum: lerp(175, 125, t) }),
    scanEvery: 3, scan: (t) => ({ acne: lerp(31, 9, t), redness: lerp(19, 14, t), ita: 27 }),
  },
  {
    id: "p-nusrat", displayName: "Nusrat J.", age: 31, sex: "F", cityId: "chittagong", skinTendency: "combination",
    mainConcern: "Stinging and new redness since starting an exfoliant", days: 30, routineAgeDays: 24,
    routine: { morning: ["gentle-cleanser", "moisturizer", "sunscreen"], evening: ["gentle-cleanser", "gentle-exfoliant", "moisturizer"] },
    adherence: () => 0.92, checkinProb: 0.95,
    irritation: (t, r) => (t > 0.85 ? 2 : t > 0.6 ? (r() < 0.6 ? 1 : 0) : 0),
    sensorProb: 0.9, sensor: (t) => ({ hydration: lerp(52, 34, t), ph: lerp(5.1, 6.3, late(t, 0.3)), tewl: lerp(10, 29, late(t, 0.3)), erythema: lerp(9, 23, late(t, 0.4)), sebum: 80 }),
    scanEvery: 4, scan: (t) => ({ acne: 5, redness: lerp(13, 22, late(t, 0.4)), ita: 36 }),
  },
  {
    id: "p-tanvir", displayName: "Tanvir H.", age: 19, sex: "M", cityId: "dhaka", skinTendency: "oily",
    mainConcern: "Recurring breakouts on the forehead", days: 30, routineAgeDays: 30,
    routine: { morning: ["gentle-cleanser", "gel-moisturizer", "sunscreen"], evening: ["gentle-cleanser", "salicylic-acid-2-percent", "moisturizer"] },
    adherence: () => 0.4, checkinProb: 0.75,
    irritation: () => 0,
    sensorProb: 0.4, sensor: () => ({ hydration: 50, ph: 5.4, tewl: 12, erythema: 12, sebum: 190 }),
    scanEvery: 4, scan: () => ({ acne: 26, redness: 17, ita: 22 }),
  },
  {
    id: "p-farzana", displayName: "Farzana A.", age: 27, sex: "F", cityId: "rajshahi", skinTendency: "dry",
    mainConcern: "Dry, tight skin and flaking", days: 30, routineAgeDays: 28,
    routine: { morning: ["gentle-cleanser", "moisturizer", "sunscreen"], evening: ["gentle-cleanser", "ceramide-moisturizer"] },
    adherence: () => 0.88, checkinProb: 0.9,
    irritation: (t, r) => (t < 0.3 && r() < 0.4 ? 1 : 0),
    sensorProb: 0.85, sensor: (t) => ({ hydration: lerp(25, 45, t), ph: lerp(5.7, 5.2, t), tewl: lerp(25, 13, t), erythema: 10, sebum: 40 }),
    scanEvery: 5, scan: () => ({ acne: 2, redness: 14, ita: 40 }),
  },
  {
    id: "p-sadia", displayName: "Sadia K.", age: 35, sex: "F", cityId: "sylhet", skinTendency: "normal",
    mainConcern: "Uneven tone, wants a maintenance routine", days: 30, routineAgeDays: 30,
    routine: { morning: ["gentle-cleanser", "niacinamide", "moisturizer", "sunscreen"], evening: ["gentle-cleanser", "moisturizer"] },
    adherence: () => 0.93, checkinProb: 0.95,
    irritation: () => 0,
    sensorProb: 0.7, sensor: () => ({ hydration: 56, ph: 5.0, tewl: 9, erythema: 8, sebum: 90 }),
    scanEvery: 4, scan: () => ({ acne: 2, redness: 13, ita: 33 }),
  },
  {
    id: "p-imran", displayName: "Imran C.", age: 29, sex: "M", cityId: "khulna", skinTendency: "combination",
    mainConcern: "Mild acne; switched to a new face wash this week", days: 30, routineAgeDays: 30,
    routine: { morning: ["gentle-cleanser", "moisturizer", "sunscreen"], evening: ["gentle-cleanser", "salicylic-acid-2-percent", "moisturizer"] },
    adherence: () => 0.85, checkinProb: 0.9,
    irritation: () => 0,
    sensorProb: 0.6, sensor: (t) => ({ hydration: 50, ph: lerp(5.1, 5.4, late(t, 0.85)), tewl: lerp(10, 17, late(t, 0.85)), erythema: lerp(10, 19, late(t, 0.9)), sebum: 110 }),
    scanEvery: 4, scan: () => ({ acne: 8, redness: 15, ita: 30 }),
    events: [
      { daysAgo: 1, redFlags: ["swelling"], irritation: 3, note: "নতুন ফেসওয়াশ ব্যবহারের পর চোখের নিচে ফুলে গেছে" },
      { daysAgo: 0, redFlags: ["swelling", "rapidChange"], irritation: 3, note: "ফোলা বাড়ছে" },
    ],
  },
  {
    id: "p-mitu", displayName: "Mitu R.", age: 22, sex: "F", cityId: "dhaka", skinTendency: "oily",
    mainConcern: "Shine and oily T-zone in the humid season", days: 30, routineAgeDays: 30,
    routine: { morning: ["gentle-cleanser", "niacinamide", "gel-moisturizer", "sunscreen"], evening: ["gentle-cleanser", "salicylic-acid-2-percent", "gel-moisturizer"] },
    adherence: () => 0.78, checkinProb: 0.85,
    irritation: () => 0,
    sensorProb: 0.75, sensor: (t) => ({ hydration: 58, ph: 5.1, tewl: 7, erythema: 9, sebum: lerp(205, 185, t) }),
    scanEvery: 4, scan: (t) => ({ acne: lerp(13, 10, t), redness: 15, ita: 31 }),
  },
  {
    id: "p-arif", displayName: "Arif S.", age: 40, sex: "M", cityId: "barishal", skinTendency: "unknown",
    mainConcern: "New patient: dark spots on the cheeks", days: 4, routineAgeDays: 4,
    routine: { morning: ["gentle-cleanser", "moisturizer", "sunscreen"], evening: ["gentle-cleanser", "moisturizer"] },
    adherence: () => 0.7, checkinProb: 0.75,
    irritation: () => 0,
    sensorProb: 0.5, sensor: () => ({ hydration: 48, ph: 5.3, tewl: 11, erythema: 11, sebum: 100 }),
    scanEvery: 99, scan: () => ({ acne: 1, redness: 15, ita: 18 }),
  },
];

/** Small deterministic PRNG (mulberry32): the same cohort for the same day, every run. */
function rng(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
const seedOf = (s: string) => [...s].reduce((h, c) => (Math.imul(h, 31) + c.charCodeAt(0)) | 0, 7);
const r1 = (x: number) => Math.round(x * 10) / 10;

export function buildCohort(today: string): Patient[] {
  const end = Date.parse(`${today}T12:00:00Z`);
  return ARCHETYPES.map((a) => {
    const r = rng(seedOf(a.id));
    const noise = (sd: number) => (r() + r() + r() - 1.5) * sd; // ~normal
    const steps: Patient["routine"]["steps"] = [
      ...a.routine.morning.map((blockId, i) => ({ id: `am-${i + 1}`, blockId, period: "morning" as const, addedBy: "system" as const })),
      ...a.routine.evening.map((blockId, i) => ({ id: `pm-${i + 1}`, blockId, period: "evening" as const, addedBy: "system" as const })),
    ];
    const routine = { steps, changedAt: isoDay(end - a.routineAgeDays * 86_400_000) };

    const raw: RawDay[] = [];
    for (let i = a.days - 1; i >= 0; i--) {
      const t = a.days > 1 ? (a.days - 1 - i) / (a.days - 1) : 1;
      const date = isoDay(end - i * 86_400_000);
      const event = a.events?.find((e) => e.daysAgo === i);
      const checkedIn = event ? true : i === 0 || r() < a.checkinProb;
      const p = a.adherence(t);
      const stepsDone = steps.filter(() => r() < p).map((s) => s.id);
      const day: RawDay = {
        date, checkedIn, stepsDone,
        irritation: Math.max(0, Math.min(3, Math.round(event?.irritation ?? a.irritation(t, r)))) as RawDay["irritation"],
        redFlags: event?.redFlags ?? [],
        note: event?.note ?? null,
      };
      if (r() < a.sensorProb || event) {
        const v = a.sensor(t);
        day.sensor = {
          hydration: r1(v.hydration + noise(2)), ph: Math.round((v.ph + noise(0.08)) * 100) / 100, tewl: r1(Math.max(2, v.tewl + noise(1))),
          erythema: r1(Math.max(0, v.erythema + noise(1))), sebum: Math.round(v.sebum + noise(8)), source: "ble",
        };
      }
      if (i % a.scanEvery === 0 || (a.days <= 4 && i === 0)) {
        const v = a.scan(t);
        day.scan = { acneCount: Math.max(0, Math.round(v.acne + noise(2))), rednessIdx: r1(v.redness + noise(0.8)), ita: r1(v.ita + noise(1)) };
      }
      raw.push(day);
    }
    return {
      id: a.id, displayName: a.displayName, age: a.age, sex: a.sex, cityId: a.cityId, skinTendency: a.skinTendency,
      mainConcern: a.mainConcern, synthetic: true, live: false, sharedAt: null, routine, days: computeDays(a.id, routine, raw),
    };
  });
}
