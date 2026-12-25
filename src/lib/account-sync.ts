import { create } from "zustand";
import { persist } from "zustand/middleware";
import { repository } from "@/adapters/store/repository";
import { AccountStateSchema, type AccountState, type MeResponse, type SensorMeasurement, type VisionResult } from "@/contracts";
import type { Consent, Profile } from "@/db/schema";
import { clearAllLocal } from "@/lib/clear-local";
import { mergeStates } from "@/lib/account-merge";
import { restoreLocalState } from "@/lib/restore-local";
import { loadSkinSnapshot } from "@/lib/skin-snapshot";
import { useAgentStore } from "@/store/agent-store";
import { useAppStore } from "@/store/app-store";
import { useCheckInStore, type SavedReport } from "@/store/checkin-store";
import { useClinicStore } from "@/store/clinic-store";
import { useDemoStore } from "@/store/demo-store";
import { useRoutineLog } from "@/store/routine-log-store";
import { useSensorStore } from "@/store/sensor-store";
import { useSession } from "@/store/session-store";
import { useVisionStore } from "@/store/vision-store";

/** Which account the data on this device belongs to, and which saved revision it is based on. */
interface SyncState { userId: string | null; rev: number; dirty: boolean; status: "idle" | "saving" | "error" }
export const useSync = create<SyncState>()(persist((): SyncState => ({ userId: null, rev: 0, dirty: false, status: "idle" }), {
  name: "skinmap-sync-store", partialize: ({ userId, rev, dirty }) => ({ userId, rev, dirty }),
}));

export const hasOwnProfile = () => { const p = useAppStore.getState().profile; return !!p && !p.isSynthetic; };

/** Everything on the device, or null for a demo persona, which is never uploaded. */
async function collect(): Promise<AccountState | null> {
  const { profile, consent } = useAppStore.getState();
  if (!profile || profile.isSynthetic) return null;
  const { prefs, notifications, custom, today, cloudPhotoConsent, contributorId, contributions } = useAgentStore.getState();
  const { shareId, patientId, sharedAt, acceptedIds, acceptedChanges, doctorChangedAt } = useClinicStore.getState();
  const hold = await loadSkinSnapshot().then((s) => s.result.routineChange !== "none", () => false);
  const r = AccountStateSchema.safeParse(JSON.parse(JSON.stringify({
    v: 1, profile, consent, hold, ticks: useRoutineLog.getState().done, reports: useCheckInStore.getState().days,
    agent: { prefs, notifications, custom, today, cloudPhotoConsent, contributorId, contributions },
    measurements: useSensorStore.getState().measurements, scans: useVisionStore.getState().results,
    clinic: { shareId, patientId, sharedAt, acceptedIds, acceptedChanges, doctorChangedAt },
  })));
  if (!r.success) throw new Error(`cannot save: ${r.error.issues[0]?.path.join(".")}`);
  return r.data;
}

let applying = false;
/** Puts a saved copy on this device and rebuilds the in-memory data from it. */
async function apply(s: AccountState) {
  applying = true;
  try {
    const profile = s.profile as unknown as Profile;
    useAppStore.setState({ profile, consent: s.consent as Consent | null, isOnboarded: true, hasImageConsent: !!(s.consent as Consent | null)?.imageAnalysis });
    useAgentStore.setState(s.agent);
    useRoutineLog.setState({ done: s.ticks });
    useCheckInStore.setState({ days: s.reports as Record<string, SavedReport> });
    useSensorStore.setState({ measurements: s.measurements as unknown as SensorMeasurement[] });
    useVisionStore.setState({ results: s.scans as unknown as VisionResult[] });
    useClinicStore.setState(s.clinic);
    useDemoStore.getState().resetDemo(); // no demo day offset on real data
    await repository.loadOwn(profile);
    await restoreLocalState();
  } finally {
    applying = false;
  }
}

const api = (method: string, path: string, body?: unknown) =>
  fetch(`/api/account${path}`, { method, cache: "no-store", ...(body !== undefined && { headers: { "content-type": "application/json" }, body: JSON.stringify(body) }) });

let running: Promise<boolean> | null = null;
/** Saves this device's data. Calls that come while one is running are covered by the `dirty` flag. */
export function push(): Promise<boolean> {
  running ??= (async () => {
    try {
      for (let i = 0; i < 4; i++) {
        const { userId, rev } = useSync.getState();
        if (!userId || useSession.getState().me?.user?.id !== userId) return false;
        useSync.setState({ dirty: false, status: "saving" });
        const state = await collect();
        if (!state) { useSync.setState({ status: "idle" }); return true; }
        const r = await api("PUT", "/state", { rev, state });
        if (r.ok) {
          useSync.setState({ rev: ((await r.json()) as { rev: number }).rev, status: "idle" });
          if (!useSync.getState().dirty) return true;
        } else if (r.status === 409) {
          const now = (await r.json()) as { rev: number; state: AccountState | null };
          if (now.state) await apply(mergeStates(state, now.state));
          useSync.setState({ rev: now.rev, dirty: true });
        } else throw new Error(String(r.status));
      }
      return false;
    } catch {
      useSync.setState({ dirty: true, status: "error" });
      return false;
    }
  })().finally(() => { running = null; });
  return running;
}

/** Saves shortly after any change. Returns the stop function. */
export function startAutoSave(): () => void {
  let timer: ReturnType<typeof setTimeout> | undefined;
  const later = () => {
    if (applying || !useSync.getState().userId) return;
    useSync.setState({ dirty: true });
    clearTimeout(timer);
    timer = setTimeout(() => void push(), 1500);
  };
  const flush = () => { if (useSync.getState().dirty) void push(); };
  const hidden = () => { if (document.visibilityState === "hidden") flush(); };
  const stops = [useAppStore, useAgentStore, useRoutineLog, useCheckInStore, useSensorStore, useVisionStore, useClinicStore].map((s) => s.subscribe(later));
  window.addEventListener("online", flush);
  document.addEventListener("visibilitychange", hidden);
  return () => { clearTimeout(timer); stops.forEach((f) => f()); window.removeEventListener("online", flush); document.removeEventListener("visibilitychange", hidden); };
}

/** Asks the server who is signed in. Offline: null, and the app goes on with what is on the device. */
export async function loadMe(): Promise<MeResponse | null> {
  try {
    const r = await fetch("/api/account/me", { cache: "no-store", signal: AbortSignal.timeout(5000) });
    if (!r.ok) return null;
    const me = (await r.json()) as MeResponse;
    useSession.getState().setMe(me);
    if (me.user?.role === "user") useAgentStore.getState().setPremium(me.user.premiumUntil > Date.now());
    return me;
  } catch {
    return null;
  }
}

/** Brings the device and the account together: at app start and right after signing in. */
export async function syncAccount(me: MeResponse | null): Promise<void> {
  const user = me?.user;
  if (!user || user.role !== "user") return;
  const s = useSync.getState();
  if (s.userId !== user.id) {
    if (s.userId || !hasOwnProfile() || me.rev > 0) { useClinicStore.getState().reset(); await clearAllLocal(); } // another person's data, or a demo persona, must not end up in this account
    useAgentStore.getState().setPremium(user.premiumUntil > Date.now());
    useSync.setState({ userId: user.id, rev: 0, dirty: false }); // last: auto-save marks every store change above as unsaved, which would block the download below
  }
  if (me.rev > useSync.getState().rev && !useSync.getState().dirty) {
    const r = await api("GET", "/state");
    if (!r.ok) return;
    const d = (await r.json()) as { rev: number; state: AccountState | null };
    if (d.state) await apply(d.state);
    useSync.setState({ rev: d.rev });
  } else if (hasOwnProfile() && (me.rev === 0 || useSync.getState().dirty)) await push();
}

/** Ends the session and empties the device. False = something is not saved yet, nothing was done. */
export async function signOut(force = false): Promise<boolean> {
  if (!force && useSync.getState().userId && useSync.getState().dirty && !(await push())) return false;
  const { unsubscribePush } = await import("@/lib/notify");
  const endpoint = await unsubscribePush();
  const r = await api("POST", "/logout", { endpoint }).catch(() => null);
  if (!r?.ok) return false;
  await forgetDevice();
  return true;
}
/** Removes the account's data from this device only. */
export async function forgetDevice() {
  useSync.setState({ userId: null, rev: 0, dirty: false, status: "idle" });
  useClinicStore.getState().reset();
  await clearAllLocal();
  useAgentStore.setState({ contributorId: null, contributions: [] }); // saved with the account
  await loadMe();
}
