import protocolJson from "../../../packages/contracts/ble-protocol.json";
import { SensorPacketSchema, type DeviceCommand, type DeviceEvent, type SensorPacket } from "@/contracts";

/**
 * Probe BLE frame codec, table-driven from packages/contracts/ble-protocol.json (the same file the
 * firmware header and the Python reference codec are generated/checked from). Little-endian.
 */

interface FieldDef {
  name: string;
  type: "u8" | "i16" | "u16" | "u32";
  scale?: number;
  flag?: string;
}
interface Protocol {
  version: number;
  deviceNamePrefix: string;
  service: string;
  characteristics: { data: string; command: string; event: string; info: string };
  zones: string[];
  flags: Record<string, number>;
  fields: FieldDef[];
  commands: Record<string, number>;
  calibrateProbes: string[];
  events: Record<string, number>;
  errors: Record<string, number>;
}
const P = protocolJson as unknown as Protocol;

export const BLE = {
  namePrefix: P.deviceNamePrefix,
  service: P.service,
  characteristics: P.characteristics,
} as const;

const SIZE: Record<FieldDef["type"], number> = { u8: 1, i16: 2, u16: 2, u32: 4 };
const LIMITS: Record<FieldDef["type"], [number, number]> = { u8: [0, 255], i16: [-32768, 32767], u16: [0, 65535], u32: [0, 2 ** 32 - 1] };
export const FRAME_BYTES = P.fields.reduce((n, f) => n + SIZE[f.type], 0);

/** Round half away from zero: matches the Python reference and the firmware's lroundf. */
const round = (x: number) => Math.sign(x) * Math.floor(Math.abs(x) + 0.5);

function readRaw(v: DataView, off: number, t: FieldDef["type"]): number {
  switch (t) {
    case "u8": return v.getUint8(off);
    case "i16": return v.getInt16(off, true);
    case "u16": return v.getUint16(off, true);
    case "u32": return v.getUint32(off, true);
  }
}
function writeRaw(v: DataView, off: number, t: FieldDef["type"], raw: number) {
  switch (t) {
    case "u8": v.setUint8(off, raw); break;
    case "i16": v.setInt16(off, raw, true); break;
    case "u16": v.setUint16(off, raw, true); break;
    case "u32": v.setUint32(off, raw, true); break;
  }
}

function setPath(o: Record<string, unknown>, dotted: string, value: unknown) {
  const parts = dotted.split(".");
  let cur = o;
  for (const p of parts.slice(0, -1)) cur = (cur[p] ??= {}) as Record<string, unknown>;
  cur[parts[parts.length - 1]] = value;
}
function getPath(o: unknown, dotted: string): number | undefined {
  let cur: unknown = o;
  for (const p of dotted.split(".")) {
    if (cur === null || typeof cur !== "object") return undefined;
    cur = (cur as Record<string, unknown>)[p];
  }
  return typeof cur === "number" ? cur : undefined;
}

/** SensorPacket fields as sent on the wire (no deviceId/ts/source) plus the device's uptime. */
export type BleFrame = Omit<SensorPacket, "deviceId" | "ts" | "source"> & { uptimeMs: number };

/** Frame bytes -> frame fields, or null if the length is wrong. Values are NOT yet schema-validated. */
export function decodeFrame(bytes: DataView | Uint8Array): Record<string, unknown> | null {
  const view = bytes instanceof DataView ? bytes : new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  if (view.byteLength !== FRAME_BYTES) return null;
  const raws = new Map<string, number>();
  let off = 0;
  for (const f of P.fields) {
    raws.set(f.name, readRaw(view, off, f.type));
    off += SIZE[f.type];
  }
  const flags = raws.get("flags")!;
  const out: Record<string, unknown> = {};
  for (const f of P.fields) {
    if (f.name === "flags") continue;
    if (f.flag !== undefined && !(flags & (1 << P.flags[f.flag]))) continue;
    const raw = raws.get(f.name)!;
    setPath(out, f.name, f.name === "zone" ? P.zones[raw] : f.scale ? raw / f.scale : raw);
  }
  out.contact = !!(flags & (1 << P.flags.contact));
  return out;
}

/** Frame fields + connection context -> validated SensorPacket, or null (wrong protocol version, bad values). */
export function toSensorPacket(frame: Record<string, unknown>, ctx: { deviceId: string; ts: number }): SensorPacket | null {
  const { uptimeMs: _uptime, ...rest } = frame;
  void _uptime;
  const parsed = SensorPacketSchema.safeParse({ ...rest, deviceId: ctx.deviceId, ts: Math.round(ctx.ts), source: "ble" });
  return parsed.success ? parsed.data : null;
}

/** Inverse of decodeFrame (used by tests and fake peripherals; the firmware has its own C++ encoder). */
export function encodeFrame(pkt: Partial<BleFrame> & Record<string, unknown>, uptimeMs: number): Uint8Array {
  const buf = new ArrayBuffer(FRAME_BYTES);
  const view = new DataView(buf);
  let flags = pkt.contact ? 1 << P.flags.contact : 0;
  for (const f of P.fields) if (f.flag !== undefined && getPath(pkt, f.name) !== undefined) flags |= 1 << P.flags[f.flag];
  let off = 0;
  for (const f of P.fields) {
    let raw: number;
    if (f.name === "flags") raw = flags;
    else if (f.name === "zone") {
      raw = P.zones.indexOf(String(pkt.zone));
      if (raw < 0) throw new Error(`unknown zone ${String(pkt.zone)}`);
    } else if (f.name === "uptimeMs") raw = uptimeMs;
    else if (f.name === "v") raw = typeof pkt.v === "number" ? pkt.v : 1;
    else {
      const v = getPath(pkt, f.name);
      if (v === undefined && f.flag === undefined) throw new Error(`missing required field ${f.name}`);
      raw = v === undefined ? 0 : round(v * (f.scale ?? 1));
    }
    const [lo, hi] = LIMITS[f.type];
    if (raw < lo || raw > hi) throw new Error(`${f.name}=${raw} out of range for ${f.type}`);
    writeRaw(view, off, f.type, raw);
    off += SIZE[f.type];
  }
  return new Uint8Array(buf);
}

/** DeviceCommand -> 2 command bytes, or null when BLE cannot carry it (e.g. simulator-only setScenario). */
export function encodeCommand(cmd: DeviceCommand): Uint8Array | null {
  const id = P.commands[cmd.cmd];
  if (id === undefined) return null;
  let arg = 0;
  if (cmd.cmd === "setZone") arg = P.zones.indexOf(cmd.zone);
  else if (cmd.cmd === "calibrate") arg = P.calibrateProbes.indexOf(cmd.probe);
  if (arg < 0) return null;
  return Uint8Array.of(id, arg);
}

const nameOf = (table: Record<string, number>, id: number) => Object.keys(table).find((k) => table[k] === id);

/** Event characteristic bytes [event, arg] -> DeviceEvent. */
export function decodeEvent(bytes: Uint8Array, deviceId: string): DeviceEvent | null {
  if (bytes.length < 2) return null;
  const event = nameOf(P.events, bytes[0]) as DeviceEvent["event"] | undefined;
  if (!event) return null;
  const arg = bytes[1];
  let detail: string | undefined;
  if (event === "ack") detail = nameOf(P.commands, arg);
  else if (event === "calibrated") detail = P.calibrateProbes[arg];
  else if (event === "error") detail = nameOf(P.errors, arg) ?? `code ${arg}`;
  return { event, deviceId, ...(detail ? { detail } : {}) };
}

/** Maps the device's u32 uptime (ms, wraps every ~49.7 days) to epoch ms, anchored at the first frame. */
export class UptimeClock {
  private offset: number | null = null;
  private last = 0;
  private wraps = 0;

  toEpoch(uptimeMs: number, now: number = Date.now()): number {
    if (this.offset === null) {
      this.offset = now - uptimeMs;
      this.last = uptimeMs;
    }
    if (uptimeMs < this.last - 2 ** 31) this.wraps++; // u32 wrapped
    this.last = uptimeMs;
    return this.offset + this.wraps * 2 ** 32 + uptimeMs;
  }
}
