import type { Concern, Profile, RoutinePlan, RoutineStep } from "@/db/schema";
import blocksData from "@/content/bn/routine-blocks.json";

export type RoutineCategory = "cleanse" | "treat" | "hydrate" | "protect";

export interface RoutineBlock {
  id: string;
  nameBn: string;
  /** English name, used by the doctor portal and the API */
  nameEn: string;
  category: RoutineCategory;
  categoryBn: string;
  whyBn: string;
  whyEn: string;
  howBn: string[];
  amountBn: string;
  waitBn: string;
  frequencyBn: string;
  tipBn: string;
  avoidWithBn: string | null;
  periods: ("morning" | "evening")[];
  source: string;
  status: "draft_review_planned";
}

const ALL_BLOCKS = blocksData as RoutineBlock[];

/** Every block a routine (or a doctor) can use. */
export const ROUTINE_BLOCKS: readonly RoutineBlock[] = ALL_BLOCKS;

export function getBlock(id: string): RoutineBlock | undefined {
  return ALL_BLOCKS.find((b) => b.id === id);
}

const step = (id: string, blockId: string, order: number): RoutineStep => {
  const b = getBlock(blockId)!;
  return { id, blockId, nameBn: b.nameBn, whyBn: b.whyBn, order, contentSource: b.source, contentStatus: b.status };
};

/** Basic routine for everyone: cleanser + sunscreen, cleanser + moisturizer. */
export function buildInitialRoutine(): { morning: RoutineStep[]; evening: RoutineStep[] } {
  return {
    morning: [step("am-1", "gentle-cleanser", 1), step("am-2", "sunscreen", 2)],
    evening: [step("pm-1", "gentle-cleanser", 1), step("pm-2", "moisturizer", 2)],
  };
}

const ACTIVE: Partial<Record<Concern, string>> = { acne: "salicylic-acid-2-percent", oil: "niacinamide", dark_spots: "azelaic-acid-10" };

/**
 * A person's own routine, from their profile. Deterministic, so the app and the reminder server always agree. Starts small:
 * at most one active ingredient, and none for gentleOnly. Step ids are tied to the product, so old ticks keep their meaning.
 */
export function planFromProfile(p: Pick<Profile, "id" | "skinTendency" | "concern" | "gentleOnly" | "createdAt" | "routineChangedAt">): RoutinePlan {
  const oily = p.skinTendency === "oily";
  const rich = p.skinTendency === "dry" || p.concern === "dryness" || p.concern === "redness";
  const active = p.gentleOnly ? undefined : ACTIVE[p.concern ?? "general"];
  const ids = (prefix: string, blocks: string[]) => blocks.map((b, i) => step(`${prefix}-${b}`, b, i + 1));
  const changedAt = new Date(p.routineChangedAt ?? p.createdAt);
  return {
    id: `plan-${p.id}`, profileId: p.id, createdAt: new Date(p.createdAt), changedAt, source: "rule-derived", isFrozen: true,
    morningSteps: ids("am", ["gentle-cleanser", ...(oily ? ["gel-moisturizer"] : []), "sunscreen"]),
    eveningSteps: ids("pm", ["gentle-cleanser", ...(active ? [active] : []), rich ? "ceramide-moisturizer" : "moisturizer"]),
  };
}

export function simplifyRoutine(
  currentMorning: RoutineStep[],
  currentEvening: RoutineStep[]
): { morning: RoutineStep[]; evening: RoutineStep[] } {
  // In demo: simplify removes anything that isn't cleanser/moisturizer/sunscreen
  const safeIds = ["gentle-cleanser", "moisturizer", "sunscreen"];
  return {
    morning: currentMorning.filter((s) => safeIds.includes(s.blockId)),
    evening: currentEvening.filter((s) => safeIds.includes(s.blockId)),
  };
}
