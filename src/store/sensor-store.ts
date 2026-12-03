import { create } from "zustand";
import { persist } from "zustand/middleware";
import type { SensorMeasurement, SensorZone } from "@/contracts";

const MAX_HISTORY = 50;

interface SensorState {
  /** newest first */
  measurements: SensorMeasurement[];
  addMeasurement: (m: SensorMeasurement) => void;
  clear: () => void;
}

export const useSensorStore = create<SensorState>()(
  persist(
    (set) => ({
      measurements: [],
      addMeasurement: (m) => set((s) => ({ measurements: [m, ...s.measurements].slice(0, MAX_HISTORY) })),
      clear: () => set({ measurements: [] }),
    }),
    { name: "skinmap-sensor-store" },
  ),
);

/** Latest measurement per zone from a newest-first list. */
export function latestByZone(list: SensorMeasurement[]): Partial<Record<SensorZone, SensorMeasurement>> {
  const out: Partial<Record<SensorZone, SensorMeasurement>> = {};
  for (const m of list) if (!out[m.zone]) out[m.zone] = m;
  return out;
}
