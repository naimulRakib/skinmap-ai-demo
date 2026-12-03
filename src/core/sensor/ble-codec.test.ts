import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { SensorPacketSchema } from "@/contracts";
import { decodeEvent, decodeFrame, encodeCommand, encodeFrame, FRAME_BYTES, toSensorPacket, UptimeClock } from "./ble-codec";

interface Vector { name: string; uptimeMs: number; packet: Record<string, unknown>; hex: string }
const golden = JSON.parse(readFileSync(new URL("../../../packages/contracts/ble-golden.json", import.meta.url), "utf8")) as { frameBytes: number; vectors: Vector[] };
const bytes = (hex: string) => Uint8Array.from(hex.match(/../g)!.map((h) => parseInt(h, 16)));
const hex = (u: Uint8Array) => [...u].map((b) => b.toString(16).padStart(2, "0")).join("");

describe("frame layout", () => {
  it("matches the golden file's frame size", () => {
    expect(FRAME_BYTES).toBe(golden.frameBytes);
    expect(FRAME_BYTES).toBe(50);
  });
});

describe.each(golden.vectors)("golden vector: $name", (v) => {
  it("TS encoder reproduces the Python reference bytes exactly", () => {
    expect(hex(encodeFrame(v.packet, v.uptimeMs))).toBe(v.hex);
  });
  it("TS decoder recovers every field within quantisation error", () => {
    const d = decodeFrame(bytes(v.hex))!;
    expect(d.uptimeMs).toBe(v.uptimeMs);
    expect(d.zone).toBe(v.packet.zone);
    expect(d.contact).toBe(v.packet.contact);
    for (const key of ["skinTempC", "ambientTempC", "ambientRH", "hydrationAU", "tewl", "ph", "sebumUgCm2", "melaninIndex", "erythemaIndex"]) {
      if (v.packet[key] === undefined) expect(d[key]).toBeUndefined();
      else expect(d[key] as number).toBeCloseTo(v.packet[key] as number, 1);
    }
    for (const [ch, val] of Object.entries(v.packet.spectral as Record<string, number>)) {
      expect((d.spectral as Record<string, number>)[ch]).toBeCloseTo(val, 3);
    }
  });
  it("decodes into a contract-valid SensorPacket", () => {
    const pkt = toSensorPacket(decodeFrame(bytes(v.hex))!, { deviceId: "SkinMap-Probe-A1B2", ts: 1_800_000_000_000 });
    expect(pkt).not.toBeNull();
    expect(SensorPacketSchema.safeParse(pkt).success).toBe(true);
    expect(pkt!.source).toBe("ble");
  });
});

describe("robustness", () => {
  it("rejects frames of the wrong length (truncated by a small MTU) instead of guessing", () => {
    expect(decodeFrame(bytes(golden.vectors[0].hex).slice(0, 20))).toBeNull();
    expect(decodeFrame(new Uint8Array(51))).toBeNull();
  });
  it("rejects a different protocol version and out-of-range values at the schema", () => {
    const b = bytes(golden.vectors[0].hex);
    b[0] = 2;
    expect(toSensorPacket(decodeFrame(b)!, { deviceId: "d", ts: 1 })).toBeNull();
    const ph = bytes(golden.vectors[0].hex);
    new DataView(ph.buffer).setUint16(22, 60000, true); // pH field (offset 22) -> 600, outside 3..9
    expect(decodeFrame(ph)!.ph).toBe(600); // the decoder read the right field...
    expect(toSensorPacket(decodeFrame(ph)!, { deviceId: "d", ts: 1 })).toBeNull(); // ...and the schema rejects it
  });
  it("encoder refuses overflow, missing required fields and unknown zones", () => {
    const p = golden.vectors[0].packet;
    expect(() => encodeFrame({ ...p, hydrationAU: 7000 }, 0)).toThrow(/out of range/);
    expect(() => encodeFrame({ ...p, skinTempC: undefined }, 0)).toThrow(/missing/);
    expect(() => encodeFrame({ ...p, zone: "elbow" as never }, 0)).toThrow(/zone/);
  });
});

describe("commands and events", () => {
  it("encodes commands exactly like the Python reference", () => {
    expect([...encodeCommand({ cmd: "start" })!]).toEqual([1, 0]);
    expect([...encodeCommand({ cmd: "stop" })!]).toEqual([2, 0]);
    expect([...encodeCommand({ cmd: "setZone", zone: "chin" })!]).toEqual([3, 4]);
    expect([...encodeCommand({ cmd: "calibrate", probe: "whiteTile" })!]).toEqual([4, 2]);
    expect(encodeCommand({ cmd: "setScenario", scenario: "irritated" })).toBeNull();
  });
  it("decodes events with human-readable details", () => {
    expect(decodeEvent(Uint8Array.of(1, 0), "d")).toEqual({ event: "hello", deviceId: "d" });
    expect(decodeEvent(Uint8Array.of(2, 3), "d")).toEqual({ event: "ack", deviceId: "d", detail: "setZone" });
    expect(decodeEvent(Uint8Array.of(4, 1), "d")).toEqual({ event: "calibrated", deviceId: "d", detail: "ph7" });
    expect(decodeEvent(Uint8Array.of(3, 3), "d")).toEqual({ event: "error", deviceId: "d", detail: "calibrationFailed" });
    expect(decodeEvent(Uint8Array.of(99, 0), "d")).toBeNull();
    expect(decodeEvent(Uint8Array.of(1), "d")).toBeNull();
  });
});

describe("UptimeClock", () => {
  it("anchors to the first frame and advances with uptime", () => {
    const c = new UptimeClock();
    expect(c.toEpoch(10_000, 1_000_000)).toBe(1_000_000);
    expect(c.toEpoch(10_200, 1_000_999)).toBe(1_000_200); // device time is trusted, not arrival time
  });
  it("survives the u32 uptime wrap", () => {
    const c = new UptimeClock();
    const t0 = c.toEpoch(2 ** 32 - 100, 5_000_000);
    const t1 = c.toEpoch(100, 5_000_200);
    expect(t1 - t0).toBe(200);
  });
});
