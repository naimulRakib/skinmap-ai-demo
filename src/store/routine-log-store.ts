import { create } from "zustand";
import { persist } from "zustand/middleware";

/** Steps ticked on the routine page, per local day (YYYY-MM-DD). Persisted so ticks survive a refresh. */
interface RoutineLogState {
  done: Record<string, string[]>;
  setDay: (date: string, stepIds: string[]) => void;
  clear: () => void;
}

export const useRoutineLog = create<RoutineLogState>()(
  persist(
    (set) => ({
      done: {},
      setDay: (date, stepIds) => set((s) => ({ done: { ...s.done, [date]: stepIds } })),
      clear: () => set({ done: {} }),
    }),
    { name: "skinmap-routine-log" },
  ),
);
