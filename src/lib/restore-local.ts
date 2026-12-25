import { repository } from "@/adapters/store/repository";
import { applyDoctorChanges } from "@/core/routine/doctor";
import { useAppStore } from "@/store/app-store";
import { useCheckInStore } from "@/store/checkin-store";
import { useClinicStore } from "@/store/clinic-store";
import { useRoutineLog } from "@/store/routine-log-store";

/**
 * The repository is in-memory and reseeded from the persona on refresh. Re-apply what the user did that lives in
 * localStorage: accepted doctor changes, check-in reports and routine ticks (the log is authoritative for that day's completed steps).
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
  const ticks = useRoutineLog.getState().done, reports = useCheckInStore.getState().days;
  for (const day of new Set([...Object.keys(ticks), ...Object.keys(reports)])) {
    const report = reports[day]?.profileId === profile.id ? reports[day] : undefined;
    const [y, m, d] = day.split("-").map(Number);
    const date = new Date(y, m - 1, d);
    const seeded = existing.find((c) => new Date(c.date).toDateString() === date.toDateString());
    const prev = report ?? seeded;
    await repository.saveCheckIn({
      id: seeded?.id ?? `checkin-routine-${day}`, profileId: profile.id, date,
      completedStepIds: ticks[day] ?? seeded?.completedStepIds ?? [],
      irritationLevel: prev?.irritationLevel ?? 0, redFlags: prev?.redFlags ?? [], note: prev?.note ?? null,
      source: "user-reported", isSynthetic: false,
    });
  }
}
