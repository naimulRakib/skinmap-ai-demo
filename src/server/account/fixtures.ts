import type { AccountState } from "@/contracts";

/** A minimal saved copy for tests. */
export const sampleState = (): AccountState => ({
  v: 1, hold: false, consent: null, ticks: {}, reports: {}, measurements: [], scans: [],
  profile: { id: "me-1", displayName: "রিনা", mainConcern: "ব্রণ", concern: "acne", gentleOnly: false, skinTendency: "oily", currentProducts: [], sunscreenHabit: "daily", cityId: "dhaka", createdAt: "2026-12-01T00:00:00.000Z", updatedAt: "2026-12-01T00:00:00.000Z", isSynthetic: false },
  agent: { prefs: { wake: "07:00", leave: "09:00", sleep: "23:00", outdoor: true }, notifications: true, custom: [], today: { day: "", doneTasks: [], moved: {}, notified: [], plan: null }, cloudPhotoConsent: null, contributorId: null, contributions: [] },
  clinic: { shareId: null, patientId: null, sharedAt: null, acceptedIds: [], acceptedChanges: [], doctorChangedAt: null },
});
