import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { SENSOR_ZONES, SensorPacketSchema, type SensorPacket } from "@/contracts";
import { DUMMY_SCENARIOS, DummyProbe } from "@/core/sensor/dummy-probe";
import { MeasurementCollector } from "@/core/sensor/collector";
import type { SensorHandlers, SensorPort } from "@/ports/sensor";
import { AutoSimAdapter, DummySensorAdapter } from "./dummy";

beforeEach(() => { vi.useFakeTimers(); });
afterEach(() => { vi.useRealTimers(); });

const measure = (scenario: (typeof DUMMY_SCENARIOS)[number], zone: (typeof SENSOR_ZONES)[number]) => {
  const p = new DummyProbe();
  p.set({ scenario, zone }, 0);
  const c = new MeasurementCollector();
  for (let i = 0; i < 100; i++) {
    const done = c.push(SensorPacketSchema.parse(p.next(i / 5, 1_000_000 + i * 200))).done;
    if (done) return done;
  }
  throw new Error("no measurement");
};

it("every scenario and zone gives valid packets and a full measurement", () => {
  for (const s of DUMMY_SCENARIOS) for (const z of SENSOR_ZONES) expect(measure(s, z).source).toBe("sim");
});
it("scenarios differ the way they should", () => {
  const ok = measure("balanced", "leftCheek"), bad = measure("irritated", "leftCheek"), dry = measure("dehydrated", "leftCheek");
  expect(bad.ph!).toBeGreaterThan(ok.ph! + 0.8);
  expect(bad.erythemaIndex!).toBeGreaterThan(ok.erythemaIndex! + 5);
  expect(dry.hydrationAU).toBeLessThan(ok.hydrationAU - 15);
});
it("falls back to the dummy probe when the simulator is not running", () => {
  let h: SensorHandlers = {};
  const sim: SensorPort = { kind: "sim", connect: () => h.onStatus?.("disconnected"), disconnect: () => {}, send: () => {}, subscribe: (x) => { h = x; return () => { h = {}; }; } };
  const a = new AutoSimAdapter("", sim, new DummySensorAdapter());
  const got: SensorPacket[] = [], st: string[] = [];
  a.subscribe({ onPacket: (p) => got.push(p), onStatus: (s) => st.push(s) });
  a.connect();
  vi.advanceTimersByTime(3000);
  expect(st.at(-1)).toBe("connected");
  expect(got.length).toBe(15);
  a.send({ cmd: "setZone", zone: "nose" });
  vi.advanceTimersByTime(200);
  expect(got.at(-1)).toMatchObject({ zone: "nose", contact: false, deviceId: "dummy-001" });
  a.disconnect();
  vi.advanceTimersByTime(1000);
  expect(got.length).toBe(16);
});
