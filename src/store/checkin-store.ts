import { create } from "zustand";
import { persist } from "zustand/middleware";
import type { CheckIn } from "@/db/schema";

/** What the user reported, per local day. Persisted: a reported warning sign must survive a refresh. */
export type SavedReport = Pick<CheckIn, "profileId" | "irritationLevel" | "redFlags" | "note">;
interface CheckInState {
  days: Record<string, SavedReport>;
  save: (day: string, report: SavedReport) => void;
  clear: () => void;
}

export const useCheckInStore = create<CheckInState>()(
  persist(
    (set) => ({
      days: {},
      save: (day, report) => set((s) => ({ days: { ...s.days, [day]: report } })),
      clear: () => set({ days: {} }),
    }),
    { name: "skinmap-checkin-store" },
  ),
);
