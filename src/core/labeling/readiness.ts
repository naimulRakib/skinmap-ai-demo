import targets from "@/content/training-targets.json";

/** How far the collection is from a first Bangladeshi model. The same numbers stop ml/acne/train_bd.py. */
export interface PeopleCount { train: number; val: number; test: number; byTone: number[] }
export interface Gap { key: "train" | "val" | "test" | "tone"; tone?: number; have: number; need: number }

export function readiness(p: PeopleCount): { ready: boolean; gaps: Gap[]; goals: Gap[] } {
  const goals: Gap[] = [
    ...(["train", "val", "test"] as const).map((key) => ({ key, have: p[key], need: targets.people[key] })),
    ...targets.tones.map((tone) => ({ key: "tone" as const, tone, have: p.byTone[tone - 1] ?? 0, need: targets.minPeoplePerTone })),
  ];
  const gaps = goals.filter((g) => g.have < g.need);
  return { ready: !gaps.length, gaps, goals };
}
