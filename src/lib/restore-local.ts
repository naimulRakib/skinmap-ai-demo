import { repository } from "@/adapters/store/repository";
import { applyDoctorChanges } from "@/core/routine/doctor";
import { useAppStore } from "@/store/app-store";
import { useClinicStore } from "@/store/clinic-store";
import { useRoutineLog } from "@/store/routine-log-store";

/**
 * The repository is in-memory and reseeded from the persona on refresh. Re-apply what the user did that lives in
 * localStorage: accepted doctor changes and routine ticks (the log is authoritative for that day's completed steps).
 */
export async function restoreLocalState(): Promise<void> {
  const plan = await repository.getRoutinePlan();
  const { acceptedChanges, doctorChangedAt } = useClinicStore.getState();
  if (plan && acceptedChanges.length) {
    await repository.saveRoutinePlan(applyDoctorChanges(plan, acceptedChanges, doctorChangedAt ? new Date(doctorChangedAt) : new Date()));
  }
  const profile = useAppStore.getState().profile;
  if (!profile) return;
  const existing = await repository.getRecentCheckIns(90);
  for (const [day, ids] of Object.entries(useRoutineLog.getState().done)) {
    const [y, m, d] = day.split("-").map(Number);
    const date = new Date(y, m - 1, d);
    const prev = existing.find((c) => new Date(c.date).toDateString() === date.toDateString());
    await repository.saveCheckIn({
      id: prev?.id ?? `checkin-routine-${day}`, profileId: profile.id, date,
      completedStepIds: ids,
      irritationLevel: prev?.irritationLevel ?? 0, redFlags: prev?.redFlags ?? [], note: prev?.note ?? null,
      source: "user-reported", isSynthetic: false,
    });
  }
}
