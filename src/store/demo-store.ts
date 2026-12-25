import { create } from "zustand";
import { persist } from "zustand/middleware";
import type { PersonaId } from "@/lib/constants";
import { PERSONA_IDS } from "@/lib/constants";

interface DemoState {
  // Current demo persona
  activePersonaId: PersonaId;
  // UI state
  showTalkingPoints: boolean;
  /** when the 90-second guide was started (ms); null = not running */
  tourStartedAt: number | null;
  isDemoDirectorOpen: boolean;
  isForceOffline: boolean;
  // AI mode indicator
  aiMode: "live" | "cached" | "template";
  // Demo clock offset (days added by time-travel)
  timeTravelDays: number;

  // Actions
  setPersona: (id: PersonaId) => void;
  setShowTalkingPoints: (show: boolean) => void;
  setDemoDirectorOpen: (open: boolean) => void;
  setForceOffline: (offline: boolean) => void;
  setAiMode: (mode: "live" | "cached" | "template") => void;
  advanceDay: (days?: number) => void;
  resetDemo: () => void;
  startTour: () => void;
}

const initialState = {
  activePersonaId: PERSONA_IDS.A as PersonaId,
  showTalkingPoints: false,
  tourStartedAt: null,
  isDemoDirectorOpen: false,
  isForceOffline: false,
  aiMode: "live" as const,
  timeTravelDays: 0,
};

export const useDemoStore = create<DemoState>()(
  persist(
    (set) => ({
      ...initialState,

      setPersona: (id) => set({ activePersonaId: id, timeTravelDays: 0 }),

      setShowTalkingPoints: (show) => set({ showTalkingPoints: show }),

      setDemoDirectorOpen: (open) => set({ isDemoDirectorOpen: open }),

      setForceOffline: (offline) => set({ isForceOffline: offline }),

      setAiMode: (mode) => set({ aiMode: mode }),

      advanceDay: (days = 1) =>
        set((state) => ({ timeTravelDays: state.timeTravelDays + days })),

      resetDemo: () => set({ ...initialState }),

      startTour: () => set({ showTalkingPoints: true, tourStartedAt: Date.now() }),
    }),
    {
      name: "skinmap-demo-store",
      // Only persist these fields
      partialize: (state) => ({
        activePersonaId: state.activePersonaId,
        isForceOffline: state.isForceOffline,
        timeTravelDays: state.timeTravelDays,
        showTalkingPoints: state.showTalkingPoints,
        tourStartedAt: state.tourStartedAt,
      }),
    }
  )
);
