import { create } from "zustand";
import { persist } from "zustand/middleware";
import type { DoctorChange } from "@/core/routine/doctor";

interface ClinicState {
  shareId: string | null;
  patientId: string | null;
  sharedAt: string | null;
  acceptedIds: string[];
  /** every accepted doctor change in order, re-applied after the demo reseeds the in-memory repository */
  acceptedChanges: DoctorChange[];
  doctorChangedAt: string | null;
  setShared: (shareId: string, patientId: string) => void;
  accept: (id: string, changes: DoctorChange[]) => void;
  reset: () => void;
}

const empty = { shareId: null, patientId: null, sharedAt: null, acceptedIds: [], acceptedChanges: [], doctorChangedAt: null };

export const useClinicStore = create<ClinicState>()(
  persist(
    (set) => ({
      ...empty,
      setShared: (shareId, patientId) => set({ shareId, patientId, sharedAt: new Date().toISOString() }),
      accept: (id, changes) =>
        set((s) => s.acceptedIds.includes(id) ? s : {
          acceptedIds: [...s.acceptedIds, id],
          acceptedChanges: [...s.acceptedChanges, ...changes],
          doctorChangedAt: changes.length ? new Date().toISOString() : s.doctorChangedAt,
        }),
      reset: () => set(empty),
    }),
    { name: "skinmap-clinic-store" },
  ),
);
