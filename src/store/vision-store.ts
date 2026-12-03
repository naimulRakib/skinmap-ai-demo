import { create } from "zustand";
import { persist } from "zustand/middleware";
import type { VisionResult } from "@/contracts";

const MAX_HISTORY = 20;

interface VisionState {
  /** newest first. Only numbers are stored, never the face image. */
  results: VisionResult[];
  addResult: (r: VisionResult) => void;
  clear: () => void;
}

export const useVisionStore = create<VisionState>()(
  persist(
    (set) => ({
      results: [],
      addResult: (r) => set((s) => ({ results: [r, ...s.results].slice(0, MAX_HISTORY) })),
      clear: () => set({ results: [] }),
    }),
    { name: "skinmap-vision-store" },
  ),
);
