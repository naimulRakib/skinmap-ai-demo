import { describe, it, expect } from "vitest";
import { MeasurementCollector, MEASURE_MS } from "./collector";
import { interpret, levelOf } from "./interpret";
import type { SensorPacket } from "@/contracts";

const spectral = { f415: .3, f445: .3, f480: .4, f515: .4, f555: .5, f590: .5, f630: .6, f680: .6, clear: .5, nir: .7 };
const pkt = (ts: number, over: Partial<SensorPacket> = {}): SensorPacket => ({
  v: 1, deviceId: "d", seq: 0, ts, source: "sim", zone: "chin", contact: true,
  skinTempC: 32, ambientTempC: 25, ambientRH: 50, hydrationAU: 50, ph: 5, tewl: 8,
  sebumUgCm2: 90, spectral, erythemaIndex: 8, melaninIndex: 20, batteryPct: 90, ...over,
});

describe("MeasurementCollector", () => {
  it("reports progress and finishes after MEASURE_MS on skin", () => {
    const c = new MeasurementCollector();
    expect(c.push(pkt(0)).progress).toBe(0);
    expect(c.push(pkt(MEASURE_MS / 2)).progress).toBeCloseTo(0.5);
    const end = c.push(pkt(MEASURE_MS));
    expect(end.done).not.toBeNull();
    expect(end.done!.zone).toBe("chin");
  });
  it("restarts when the probe is lifted", () => {
    const c = new MeasurementCollector();
    c.push(pkt(0));
    c.push(pkt(5000));
    expect(c.push(pkt(5200, { contact: false })).progress).toBe(0);
    expect(c.push(pkt(5400)).progress).toBe(0);
    expect(c.push(pkt(9400)).progress).toBeCloseTo(0.5);
  });
  it("restarts when the zone changes", () => {
    const c = new MeasurementCollector();
    c.push(pkt(0));
    c.push(pkt(6000));
    expect(c.push(pkt(6200, { zone: "nose" })).progress).toBe(0);
  });
});

describe("interpret", () => {
  it("classifies against thresholds", () => {
    expect(levelOf("hydration", 20)).toBe("low");
    expect(levelOf("hydration", 55)).toBe("normal");
    expect(levelOf("ph", 5.0)).toBe("normal");
    expect(levelOf("ph", 6.3)).toBe("elevated");
    expect(levelOf("tewl", 25)).toBe("elevated");
    expect(levelOf("sebum", 200)).toBe("elevated");
  });
  it("skips metrics the probe did not report", () => {
    const keys = interpret({
      deviceId: "d", source: "sim", zone: "chin", startedAt: 0, endedAt: 1, samples: 5,
      skinTempC: 32, ambientTempC: 25, ambientRH: 50, hydrationAU: 50, quality: 0.9,
    }).map((m) => m.key);
    expect(keys).toEqual(["hydration"]);
  });
});
