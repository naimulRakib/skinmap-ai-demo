import { readFileSync } from "node:fs";
import { describe, expect, it, vi } from "vitest";
import { SensorPacketSchema, type DeviceEvent, type SensorPacket } from "@/contracts";
import { BLE, encodeFrame } from "@/core/sensor/ble-codec";
import type { SensorStatus } from "@/ports/sensor";
import { BleSensorAdapter } from "./ble";

// ── a minimal fake Web Bluetooth stack ────────────────────────────────────
class FakeChar extends EventTarget {
  value: DataView | null = null;
  writes: number[][] = [];
  notifying = false;
  async startNotifications() { this.notifying = true; return this; }
  async writeValueWithoutResponse(b: BufferSource) { this.writes.push([...new Uint8Array(b as ArrayBuffer)]); }
  async writeValue(b: BufferSource) { return this.writeValueWithoutResponse(b); }
  emit(bytes: Uint8Array) {
    this.value = new DataView(bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength) as ArrayBuffer);
    this.dispatchEvent(new Event("characteristicvaluechanged"));
  }
}
function makeProbe(name = "SkinMap-Probe-A1B2") {
  const chars = { [BLE.characteristics.data]: new FakeChar(), [BLE.characteristics.event]: new FakeChar(), [BLE.characteristics.command]: new FakeChar(), [BLE.characteristics.info]: new FakeChar() };
  const server = { getPrimaryService: vi.fn(async (uuid: string) => { if (uuid !== BLE.service) throw new Error("no service"); return { getCharacteristic: async (u: string) => chars[u] }; }) };
  const device = Object.assign(new EventTarget(), {
    name,
    gatt: { connected: false, connect: vi.fn(async () => { device.gatt.connected = true; return server; }), disconnect: vi.fn(() => { device.gatt.connected = false; }) },
  });
  const bluetooth = { requestDevice: vi.fn(async () => device) };
  return { bluetooth: bluetooth as unknown as Bluetooth, requestDevice: bluetooth.requestDevice, device, data: chars[BLE.characteristics.data], event: chars[BLE.characteristics.event], command: chars[BLE.characteristics.command], server };
}
const tick = () => new Promise((r) => setTimeout(r, 0));

const golden = JSON.parse(readFileSync(new URL("../../../packages/contracts/ble-golden.json", import.meta.url), "utf8")) as { vectors: { packet: Record<string, unknown>; uptimeMs: number }[] };
const frame = (i = 0, uptime = 1000) => encodeFrame(golden.vectors[i].packet, uptime);

function connected() {
  const probe = makeProbe();
  const a = new BleSensorAdapter(probe.bluetooth);
  const statuses: SensorStatus[] = [];
  const packets: SensorPacket[] = [];
  const events: DeviceEvent[] = [];
  a.subscribe({ onStatus: (s) => statuses.push(s), onPacket: (p) => packets.push(p), onEvent: (e) => events.push(e) });
  return { probe, a, statuses, packets, events };
}

describe("BleSensorAdapter", () => {
  it("is not supported where navigator.bluetooth is missing (e.g. iOS Safari, Node)", () => {
    expect(BleSensorAdapter.isSupported()).toBe(false);
  });

  it("opens the chooser synchronously (inside the user gesture) filtered by the SkinMap service", () => {
    const { probe, a } = connected();
    a.connect();
    expect(probe.requestDevice).toHaveBeenCalledTimes(1); // before any await: still in the click handler
    expect(probe.requestDevice).toHaveBeenCalledWith({ filters: [{ services: [BLE.service] }] });
  });

  it("connects, subscribes to data + events, and greets with a hello event", async () => {
    const { probe, a, statuses, events } = connected();
    a.connect();
    await tick();
    expect(statuses).toEqual(["idle", "connecting", "connected"]);
    expect(probe.data.notifying && probe.event.notifying).toBe(true);
    expect(events[0]).toEqual({ event: "hello", deviceId: "SkinMap-Probe-A1B2" });
  });

  it("ignores a second connect() while connecting or connected", async () => {
    const { probe, a } = connected();
    a.connect();
    a.connect();
    await tick();
    a.connect();
    await tick();
    expect(probe.requestDevice).toHaveBeenCalledTimes(1);
    expect(probe.device.gatt.connect).toHaveBeenCalledTimes(1);
  });

  it("decodes frames into contract-valid packets tagged source=ble, with device-clock timestamps", async () => {
    const { probe, a, packets } = connected();
    a.connect();
    await tick();
    probe.data.emit(frame(0, 10_000));
    probe.data.emit(frame(0, 10_200));
    expect(packets).toHaveLength(2);
    for (const p of packets) {
      expect(SensorPacketSchema.safeParse(p).success).toBe(true);
      expect(p).toMatchObject({ source: "ble", deviceId: "SkinMap-Probe-A1B2", zone: "nose", contact: true });
    }
    expect(packets[1].ts - packets[0].ts).toBe(200);
    expect(packets[0].ph).toBeCloseTo(5.08, 2);
  });

  it("flags a truncated stream (small MTU) once instead of failing silently", async () => {
    const { probe, a, packets, events } = connected();
    a.connect();
    await tick();
    for (let i = 0; i < 6; i++) probe.data.emit(frame().slice(0, 20));
    expect(packets).toHaveLength(0);
    expect(events.filter((e) => e.detail === "frame_size")).toHaveLength(1);
  });

  it("drops frames from an incompatible protocol version", async () => {
    const { probe, a, packets } = connected();
    a.connect();
    await tick();
    const f = frame();
    f[0] = 2;
    probe.data.emit(f);
    expect(packets).toHaveLength(0);
  });

  it("writes commands as the 2-byte wire format and reports simulator-only ones", async () => {
    const { probe, a, events } = connected();
    a.connect();
    await tick();
    a.send({ cmd: "setZone", zone: "chin" });
    a.send({ cmd: "calibrate", probe: "ph7" });
    a.send({ cmd: "setScenario", scenario: "irritated" });
    await tick();
    expect(probe.command.writes).toEqual([[3, 4], [4, 1]]);
    expect(events.at(-1)).toMatchObject({ event: "error", detail: "unsupported_command" });
  });

  it("does not write while disconnected", () => {
    const { probe, a } = connected();
    a.send({ cmd: "start" });
    expect(probe.command.writes).toEqual([]);
  });

  it("emits exactly one hello even though the firmware sends its own", async () => {
    const { probe, a, events } = connected();
    a.connect();
    await tick();
    probe.event.emit(Uint8Array.of(1, 0)); // the firmware's hello, sent when we subscribe
    expect(events.filter((e) => e.event === "hello")).toHaveLength(1);
  });

  it("turns event-characteristic bytes into device events", async () => {
    const { probe, a, events } = connected();
    a.connect();
    await tick();
    probe.event.emit(Uint8Array.of(4, 2)); // calibrated: whiteTile
    probe.event.emit(Uint8Array.of(3, 3)); // error: calibrationFailed
    expect(events.slice(-2)).toEqual([
      { event: "calibrated", deviceId: "SkinMap-Probe-A1B2", detail: "whiteTile" },
      { event: "error", deviceId: "SkinMap-Probe-A1B2", detail: "calibrationFailed" },
    ]);
  });

  it("reports an unexpected disconnect and reconnects to the same device without the chooser", async () => {
    const { probe, a, statuses } = connected();
    a.connect();
    await tick();
    probe.device.gatt.connected = false;
    probe.device.dispatchEvent(new Event("gattserverdisconnected"));
    expect(statuses.at(-1)).toBe("disconnected");
    a.connect();
    await tick();
    expect(statuses.at(-1)).toBe("connected");
    expect(probe.requestDevice).toHaveBeenCalledTimes(1); // reused
    expect(probe.device.gatt.connect).toHaveBeenCalledTimes(2);
  });

  it("returns to idle (no error state) when the user cancels the chooser", async () => {
    const probe = makeProbe();
    probe.requestDevice.mockRejectedValueOnce(new DOMException("cancelled", "NotFoundError"));
    const a = new BleSensorAdapter(probe.bluetooth);
    const statuses: SensorStatus[] = [];
    a.subscribe({ onStatus: (s) => statuses.push(s) });
    a.connect();
    await tick();
    expect(statuses.at(-1)).toBe("idle");
    a.connect(); // can try again, and asks again because nothing was chosen
    await tick();
    expect(probe.requestDevice).toHaveBeenCalledTimes(2);
  });

  it("goes to disconnected when the GATT connection fails", async () => {
    const { probe, a, statuses } = connected();
    probe.device.gatt.connect.mockRejectedValueOnce(new Error("GATT Error: Not connected"));
    a.connect();
    await tick();
    expect(statuses.at(-1)).toBe("disconnected");
  });

  it("goes to disconnected when the service is missing (wrong device picked)", async () => {
    const { probe, a, statuses } = connected();
    probe.server.getPrimaryService.mockRejectedValueOnce(new Error("no service"));
    a.connect();
    await tick();
    expect(statuses.at(-1)).toBe("disconnected");
  });

  it("disconnect() drops the GATT link and goes idle", async () => {
    const { probe, a, statuses } = connected();
    a.connect();
    await tick();
    a.disconnect();
    expect(probe.device.gatt.disconnect).toHaveBeenCalled();
    expect(statuses.at(-1)).toBe("idle");
  });

  it("without Web Bluetooth, connect ends in disconnected instead of throwing", async () => {
    const a = new BleSensorAdapter(undefined);
    const statuses: SensorStatus[] = [];
    a.subscribe({ onStatus: (s) => statuses.push(s) });
    a.connect();
    await tick();
    expect(statuses.at(-1)).toBe("disconnected");
  });
});
