import { repository } from "@/adapters/store/repository";
import { useAgentStore } from "@/store/agent-store";
import { useCheckInStore } from "@/store/checkin-store";
import { useClinicStore } from "@/store/clinic-store";
import { useRoutineLog } from "@/store/routine-log-store";
import { useSensorStore } from "@/store/sensor-store";
import { useVisionStore } from "@/store/vision-store";

/** Ticks and reports belong to one persona: they must not follow a switch to another one. */
export function clearDailyLogs() {
  useRoutineLog.getState().clear();
  useCheckInStore.getState().clear();
}

/** Deletes the clinic's copy, then forgets the share. False = the server was not reached, so nothing was forgotten. */
export async function stopSharing(): Promise<boolean> {
  const { shareId, reset } = useClinicStore.getState();
  if (shareId) {
    try {
      const r = await fetch("/api/v1/share", { method: "DELETE", headers: { "content-type": "application/json" }, body: JSON.stringify({ shareId }) });
      if (!r.ok) return false;
    } catch {
      return false;
    }
  }
  reset();
  return true;
}

/** Everything the app keeps on this device. Withdrawal tokens of contributed photos are kept on purpose (see agent-store). */
export async function clearAllLocal() {
  await repository.resetAllData();
  clearDailyLogs();
  useAgentStore.getState().reset();
  useSensorStore.getState().clear();
  useVisionStore.getState().clear();
}

/** The user's own copy of everything on this device, without the secret tokens that delete shared data. */
export async function exportLocal(): Promise<string> {
  const { premium, prefs, custom, notifications, cloudPhotoConsent, contributions } = useAgentStore.getState();
  const { patientId, sharedAt, acceptedChanges } = useClinicStore.getState();
  return JSON.stringify({
    ...JSON.parse(await repository.exportAllData()),
    routineTicks: useRoutineLog.getState().done,
    reports: useCheckInStore.getState().days,
    sensorMeasurements: useSensorStore.getState().measurements,
    faceScans: useVisionStore.getState().results,
    agent: { premium, prefs, reminders: custom, notifications },
    photoConsent: { cloudPhotoConsent, contributedPhotos: contributions.map(({ id, at }) => ({ id, at })) },
    clinicShare: patientId ? { patientId, sharedAt, acceptedChanges } : null,
  }, null, 2);
}
