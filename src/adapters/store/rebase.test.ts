import { describe, expect, it } from "vitest";
import personaA from "@/seeds/persona-a.json";
import { rebaseSeedDates } from "./repository";
import { buildDecisionContext } from "@/core/decision/context";
import { decide } from "@/core/decision/engine";
import type { CheckIn, RoutinePlan } from "@/db/schema";

describe("rebaseSeedDates", () => {
  const now = new Date("2026-12-05T15:00:00Z");
  const out = rebaseSeedDates(personaA, now);
  const day = (v: unknown) => String(v).slice(0, 10);

  it("moves the latest check-in to yesterday and keeps the spacing", () => {
    const dates = out.checkIns.map((c) => day(c.date)).sort();
    expect(dates.at(-1)).toBe("2026-12-04");
    const orig = personaA.checkIns.map((c) => Date.parse(c.date)).sort();
    const moved = out.checkIns.map((c) => Date.parse(String(c.date))).sort();
    expect(moved.map((t, i) => t - orig[i]).every((d, _, a) => d === a[0])).toBe(true);
  });
  it("does not mutate the seed", () => {
    expect(personaA.checkIns[0].date).toBe("2026-10-04T00:00:00Z");
  });
  it("leaves the persona's decision unchanged", () => {
    const run = (seed: typeof personaA, today: Date) => decide(buildDecisionContext({ checkIns: seed.checkIns as unknown as CheckIn[], plan: seed.routinePlan as unknown as RoutinePlan, today })).state;
    const lastOrig = new Date(Math.max(...personaA.checkIns.map((c) => Date.parse(c.date))) + 86_400_000);
    expect(run(out, new Date("2026-12-05T00:00:00Z"))).toBe(run(personaA, lastOrig));
  });
});
