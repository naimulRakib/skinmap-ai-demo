import { describe, it, expect } from "vitest";
import {
  SensorPacketSchema,
  DeviceCommandSchema,
  VisionResultSchema,
  SkinStateSchema,
  averagePackets,
  type SensorPacket,
} from "./index";

const spectral = {
  f415: 0.3, f445: 0.35, f480: 0.4, f515: 0.45, f555: 0.5,
  f590: 0.55, f630: 0.6, f680: 0.62, clear: 0.55, nir: 0.7,
};

const packet = (over: Partial<SensorPacket> = {}): SensorPacket => ({
  v: 1,
  deviceId: "sim-001",
  seq: 0,
  ts: 1_000,
  source: "sim",
  zone: "leftCheek",
  contact: true,
  skinTempC: 32.4,
  ambientTempC: 30,
  ambientRH: 70,
  tewl: 10,
  hydrationAU: 50,
  ph: 5.1,
  sebumUgCm2: 80,
  spectral,
  melaninIndex: 40,
  erythemaIndex: 20,
  batteryPct: 90,
  ...over,
});

describe("SensorPacket", () => {
  it("accepts a valid packet", () => {
    expect(SensorPacketSchema.safeParse(packet()).success).toBe(true);
  });
  it("accepts a packet without optional chemistry (probe in air)", () => {
    const { tewl: _t, ph: _p, sebumUgCm2: _s, ...rest } = packet({ contact: false });
    expect(SensorPacketSchema.safeParse(rest).success).toBe(true);
  });
  it("rejects out-of-range pH and unknown zones", () => {
    expect(SensorPacketSchema.safeParse(packet({ ph: 12 })).success).toBe(false);
    expect(SensorPacketSchema.safeParse({ ...packet(), zone: "elbow" }).success).toBe(false);
  });
  it("rejects wrong protocol version", () => {
    expect(SensorPacketSchema.safeParse({ ...packet(), v: 2 }).success).toBe(false);
  });
});

describe("DeviceCommand", () => {
  it("parses commands and rejects bad ones", () => {
    expect(DeviceCommandSchema.safeParse({ cmd: "setZone", zone: "chin" }).success).toBe(true);
    expect(DeviceCommandSchema.safeParse({ cmd: "calibrate", probe: "ph7" }).success).toBe(true);
    expect(DeviceCommandSchema.safeParse({ cmd: "setZone", zone: "toe" }).success).toBe(false);
    expect(DeviceCommandSchema.safeParse({ cmd: "explode" }).success).toBe(false);
  });
});

describe("VisionResult / SkinState", () => {
  it("parses a minimal vision result", () => {
    const r = VisionResultSchema.safeParse({
      v: 1, ts: 1, ita: 22.5, mode: "cached",
      toneGroup: { fitzpatrick: 4, monk: 6 },
      quality: { blur: 120, brightness: 130, yaw: 2, pitch: -1, ok: true, reasons: [] },
      regions: [{
        name: "forehead", rednessIdx: 8.1, spotCount: 3, spotAreaPct: 0.4, shineIdx: 0.12,
        textureIdx: 1.1, acneLesions: [{ bbox: [0.1, 0.1, 0.05, 0.05], cls: "papule", conf: 0.8 }],
        wrinkleDensity: 0.02, confidence: 0.7,
      }],
    });
    expect(r.success).toBe(true);
  });
  it("parses a skin state with a sensor metric", () => {
    const r = SkinStateSchema.safeParse({
      v: 1, ts: 1, sources: ["sensor"], confidence: 0.8,
      hydration: { value: 55, level: "normal", confidence: 0.9, source: "sensor" },
    });
    expect(r.success).toBe(true);
  });
});

describe("averagePackets", () => {
  const run = (n: number, start = 0, over: Partial<SensorPacket> = {}) =>
    Array.from({ length: n }, (_, i) => packet({ seq: i, ts: start + i * 200, ...over }));

  it("returns null with no skin contact", () => {
    expect(averagePackets(run(10, 0, { contact: false }))).toBeNull();
  });
  it("drops the settling period and averages the rest", () => {
    const settling = run(15, 0, { hydrationAU: 10, ph: 7 }); // first 3 s
    const stable = run(25, 3000, { hydrationAU: 60, ph: 5 });
    const m = averagePackets([...settling, ...stable])!;
    expect(m.hydrationAU).toBeCloseTo(60, 5);
    expect(m.ph).toBeCloseTo(5, 5);
    expect(m.samples).toBe(25);
  });
  it("only uses the latest contiguous contact run", () => {
    const first = run(20, 0, { hydrationAU: 90 });
    const gap = run(3, 4000, { contact: false });
    const second = run(30, 5000, { hydrationAU: 40 });
    const m = averagePackets([...first, ...gap, ...second])!;
    expect(m.hydrationAU).toBeCloseTo(40, 5);
  });
  it("falls back to the raw run if it is shorter than the settle time, with low quality", () => {
    const m = averagePackets(run(4))!;
    expect(m.samples).toBe(4);
    expect(m.quality).toBeLessThan(0.5);
  });
});
