import type { RoutinePlan, RoutineStep } from "@/db/schema";
import { getBlock } from "./builder";

export type DoctorChange = { action: "add" | "remove" | "pause"; blockId: string; period: "morning" | "evening" };

/** Step ids for doctor-added steps start with this prefix, so the routine page can show a doctor badge. */
export const DOCTOR_STEP_PREFIX = "doc-";

/** Apply a doctor's accepted routine changes. Pure and idempotent: re-applying the same changes is a no-op. */
export function applyDoctorChanges(plan: RoutinePlan, changes: DoctorChange[], now: Date = new Date()): RoutinePlan {
  let morning = [...plan.morningSteps];
  let evening = [...plan.eveningSteps];
  let changed = false;
  for (const c of changes) {
    const list = c.period === "morning" ? morning : evening;
    let next: RoutineStep[] = list;
    if (c.action === "add") {
      const b = getBlock(c.blockId);
      if (b && !list.some((s) => s.blockId === c.blockId)) {
        next = [...list, {
          id: `${DOCTOR_STEP_PREFIX}${c.period[0]}-${c.blockId}`.slice(0, 40), blockId: c.blockId, nameBn: b.nameBn, whyBn: b.whyBn,
          order: list.length + 1, contentSource: b.source, contentStatus: "draft_review_planned",
        }];
      }
    } else if (list.some((s) => s.blockId === c.blockId)) {
      next = list.filter((s) => s.blockId !== c.blockId);
    }
    if (next !== list) changed = true;
    if (c.period === "morning") morning = next; else evening = next;
  }
  if (!changed) return plan;
  return { ...plan, morningSteps: morning, eveningSteps: evening, changedAt: now, isFrozen: true };
}
