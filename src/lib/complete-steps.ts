import { clock } from "@/adapters/clock/demo";
import { repository } from "@/adapters/store/repository";
import { localDay } from "@/core/routine/today";
import { useAppStore } from "@/store/app-store";
import { useRoutineLog } from "@/store/routine-log-store";

/** Tick (or untick) routine steps for today: same log + check-in the routine page writes, so tracking stays in one place. */
export async function setStepsDone(stepIds: string[], done: boolean): Promise<void> {
  const today = localDay(clock.today());
  const profile = useAppStore.getState().profile;
  const prev = (await repository.getRecentCheckIns(60)).find((c) => localDay(c.date) === today);
  const current = useRoutineLog.getState().done[today] ?? prev?.completedStepIds ?? [];
  const ids = done ? [...new Set([...current, ...stepIds])] : current.filter((s) => !stepIds.includes(s));
  useRoutineLog.getState().setDay(today, ids);
  if (!profile) return;
  await repository.saveCheckIn({
    id: prev?.id ?? `checkin-routine-${today}`, profileId: profile.id, date: clock.today(), completedStepIds: ids,
    irritationLevel: prev?.irritationLevel ?? 0, redFlags: prev?.redFlags ?? [], note: prev?.note ?? null,
    source: "user-reported", isSynthetic: false,
  });
}
