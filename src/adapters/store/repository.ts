import type { StoragePort } from "@/ports/storage";
import type { PersonaId } from "@/lib/constants";
import type { Profile, Consent, Scan, ScanObservation, CheckIn, RoutinePlan, Decision } from "@/db/schema";
import { planFromProfile } from "@/core/routine/builder";
import { useAppStore } from "@/store/app-store";

import personaA from "@/seeds/persona-a.json";
import personaB from "@/seeds/persona-b.json";
import personaC from "@/seeds/persona-c.json";

const SEEDS: Record<string, unknown> = {
  "persona-a": personaA,
  "persona-b": personaB,
  "persona-c": personaC,
};

type SeedData = {
  profile: Profile;
  consent: Consent;
  scans: { scan: Scan; observation: ScanObservation }[];
  checkIns: CheckIn[];
  routinePlan: RoutinePlan;
  decisions: Decision[];
};

const DAY_MS = 86_400_000;

/**
 * Synthetic personas were written with fixed 2026-09/10 dates. Shift every date by the same whole number of days
 * so the latest check-in falls on yesterday: relative spacing (and therefore every decision) is unchanged, but
 * streaks, timelines and the doctor portal line up with today.
 */
export function rebaseSeedDates<T>(seed: T, now: Date = new Date()): T {
  const s = seed as unknown as SeedData;
  const latest = Math.max(...s.checkIns.map((c) => Date.parse(String(c.date))));
  if (!Number.isFinite(latest)) return seed;
  const startOfToday = Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate());
  const shiftDays = Math.round((startOfToday - DAY_MS - Date.UTC(new Date(latest).getUTCFullYear(), new Date(latest).getUTCMonth(), new Date(latest).getUTCDate())) / DAY_MS);
  const shift = (v: unknown) => (v ? new Date(Date.parse(String(v)) + shiftDays * DAY_MS).toISOString() : v);
  const out = structuredClone(s) as SeedData;
  type Mutable = Record<string, unknown>;
  for (const c of out.checkIns as unknown as Mutable[]) c.date = shift(c.date);
  for (const x of out.scans as unknown as { scan: Mutable; observation: Mutable }[]) {
    x.scan.capturedAt = shift(x.scan.capturedAt);
    if (x.observation) x.observation.createdAt = shift(x.observation.createdAt);
  }
  const plan = out.routinePlan as unknown as Mutable;
  plan.createdAt = shift(plan.createdAt);
  plan.changedAt = shift(plan.changedAt);
  for (const d of out.decisions as unknown as Mutable[]) d.decidedAt = shift(d.decidedAt);
  return out as unknown as T;
}

// We keep scans, check-ins, decisions in memory purely for the demo session.
// In a real app, these would be in IndexedDB or a remote DB.
class MemoryStorageAdapter implements StoragePort {
  private scans: { scan: Scan; observation: ScanObservation }[] = [];
  private checkIns: CheckIn[] = [];
  private routinePlan: RoutinePlan | null = null;
  private decisions: Decision[] = [];

  async loadPersona(personaId: PersonaId): Promise<void> {
    const data = SEEDS[personaId];
    if (!data) throw new Error(`Seed data not found for ${personaId}`);

    const seed = rebaseSeedDates(data as SeedData);
    // Load into Zustand
    useAppStore.getState().setProfile(seed.profile);
    useAppStore.getState().setConsent(seed.consent);
    useAppStore.getState().setOnboarded(true);

    // Load into memory arrays
    this.scans = [...seed.scans];
    this.checkIns = [...seed.checkIns];
    this.routinePlan = seed.routinePlan;
    this.decisions = [...seed.decisions];
  }

  /** A person's own data: the routine follows from the profile, nothing is seeded. */
  async loadOwn(profile: Profile): Promise<void> {
    this.scans = [];
    this.checkIns = [];
    this.decisions = [];
    this.routinePlan = planFromProfile(profile);
  }

  async resetAllData(): Promise<void> {
    useAppStore.getState().resetApp();
    this.scans = [];
    this.checkIns = [];
    this.routinePlan = null;
    this.decisions = [];
  }

  async exportAllData(): Promise<string> {
    const profile = useAppStore.getState().profile;
    const consent = useAppStore.getState().consent;

    const data = {
      profile,
      consent,
      scans: this.scans,
      checkIns: this.checkIns,
      routinePlan: this.routinePlan,
      decisions: this.decisions,
    };
    return JSON.stringify(data, null, 2);
  }

  // Profile & Consent (uses AppStore for persistence)
  async getProfile(): Promise<Profile | null> {
    return useAppStore.getState().profile;
  }
  async saveProfile(profile: Profile): Promise<void> {
    useAppStore.getState().setProfile(profile);
  }
  async getConsent(): Promise<Consent | null> {
    return useAppStore.getState().consent;
  }
  async saveConsent(consent: Consent): Promise<void> {
    useAppStore.getState().setConsent(consent);
  }

  // Scans
  async saveScan(scan: Scan, observation: ScanObservation): Promise<void> {
    this.scans.push({ scan, observation });
  }
  async getRecentScans(limit: number = 10): Promise<{ scan: Scan; observation: ScanObservation }[]> {
    return [...this.scans]
      .sort((a, b) => new Date(b.scan.capturedAt).getTime() - new Date(a.scan.capturedAt).getTime())
      .slice(0, limit);
  }
  async getScanCountSince(date: Date): Promise<number> {
    return this.scans.filter((s) => new Date(s.scan.capturedAt) >= date).length;
  }

  // Check-ins
  /** One check-in per profile per local day: a later save for the same day replaces the earlier one. */
  async saveCheckIn(checkIn: CheckIn): Promise<void> {
    const day = new Date(checkIn.date).toDateString();
    this.checkIns = this.checkIns.filter((c) => !(c.profileId === checkIn.profileId && new Date(c.date).toDateString() === day));
    this.checkIns.push(checkIn);
  }
  async getRecentCheckIns(limit: number = 7): Promise<CheckIn[]> {
    return [...this.checkIns]
      .sort((a, b) => new Date(b.date).getTime() - new Date(a.date).getTime())
      .slice(0, limit);
  }
  async getCheckInCountSince(date: Date): Promise<number> {
    return this.checkIns.filter((c) => new Date(c.date) >= date).length;
  }

  // Routine
  async getRoutinePlan(): Promise<RoutinePlan | null> {
    return this.routinePlan;
  }
  async saveRoutinePlan(plan: RoutinePlan): Promise<void> {
    this.routinePlan = plan;
  }

  // Decisions
  async saveDecision(decision: Decision): Promise<void> {
    this.decisions.push(decision);
  }
  async getLatestDecision(): Promise<Decision | null> {
    if (this.decisions.length === 0) return null;
    return [...this.decisions].sort(
      (a, b) => new Date(b.decidedAt).getTime() - new Date(a.decidedAt).getTime()
    )[0];
  }
}

// Singleton export
export const repository = new MemoryStorageAdapter();
