import { averagePackets, type SensorMeasurement, type SensorPacket } from "@/contracts";

/** On-skin time needed per measurement: 3 s settling (dropped by averagePackets) + 5 s averaged. */
export const MEASURE_MS = 8000;

export interface CollectorUpdate {
  /** 0..1 */
  progress: number;
  /** probe currently on skin */
  contact: boolean;
  done: SensorMeasurement | null;
}

/**
 * Collects one on-skin window. Lifting the probe (contact=false) or changing zone
 * restarts the window, so a measurement never mixes two placements.
 */
export class MeasurementCollector {
  private run: SensorPacket[] = [];

  push(p: SensorPacket): CollectorUpdate {
    if (!p.contact || (this.run.length > 0 && this.run[0].zone !== p.zone)) this.run = [];
    if (p.contact) this.run.push(p);
    if (this.run.length === 0) return { progress: 0, contact: p.contact, done: null };

    const span = p.ts - this.run[0].ts;
    const progress = Math.min(1, span / MEASURE_MS);
    if (progress < 1) return { progress, contact: true, done: null };
    return { progress: 1, contact: true, done: averagePackets(this.run) };
  }
}
