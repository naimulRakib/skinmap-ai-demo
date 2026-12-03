import type { DeviceCommand } from "@/contracts";
import { BLE, decodeEvent, decodeFrame, encodeCommand, toSensorPacket, UptimeClock } from "@/core/sensor/ble-codec";
import type { SensorHandlers, SensorPort, SensorStatus } from "@/ports/sensor";

/** Consecutive undecodable frames before we tell the user (a too-small ATT MTU truncates every frame). */
const BAD_FRAME_LIMIT = 3;

/**
 * Web Bluetooth adapter for the ESP32 skin probe (Chrome / Edge on desktop and Android; not iOS Safari).
 * `connect()` must be called from a user gesture (it opens the browser's device chooser). Frames are
 * decoded with the shared protocol codec and validated against the SensorPacket contract.
 */
export class BleSensorAdapter implements SensorPort {
  readonly kind = "ble" as const;

  private handlers = new Set<SensorHandlers>();
  private status: SensorStatus = "idle";
  private device: BluetoothDevice | null = null;
  private command: BluetoothRemoteGATTCharacteristic | null = null;
  private clock = new UptimeClock();
  private badFrames = 0;
  private connecting = false;

  constructor(private bluetooth: Bluetooth | undefined = typeof navigator !== "undefined" ? navigator.bluetooth : undefined) {}

  static isSupported(): boolean {
    return typeof navigator !== "undefined" && "bluetooth" in navigator && !!navigator.bluetooth;
  }

  private get deviceId(): string {
    return (this.device?.name ?? "SkinMap-Probe").slice(0, 32);
  }

  connect(): void {
    if (this.connecting || this.status === "connected") return;
    this.connecting = true;
    this.setStatus("connecting");
    // Note: runs synchronously up to the first await, so requestDevice() stays inside the click handler's user gesture.
    void this.run().finally(() => (this.connecting = false));
  }

  private async run(): Promise<void> {
    try {
      if (!this.bluetooth) throw new Error("unsupported");
      // reuse a previously chosen device for reconnects (no chooser, no gesture needed)
      this.device ??= await this.bluetooth.requestDevice({ filters: [{ services: [BLE.service] }] });
      const device = this.device;
      device.removeEventListener("gattserverdisconnected", this.onGattDisconnected);
      device.addEventListener("gattserverdisconnected", this.onGattDisconnected);

      const server = await device.gatt!.connect();
      const service = await server.getPrimaryService(BLE.service);
      const data = await service.getCharacteristic(BLE.characteristics.data);
      const event = await service.getCharacteristic(BLE.characteristics.event);
      this.command = await service.getCharacteristic(BLE.characteristics.command);

      this.clock = new UptimeClock();
      this.badFrames = 0;
      data.addEventListener("characteristicvaluechanged", this.onData);
      event.addEventListener("characteristicvaluechanged", this.onEvent);
      await data.startNotifications();
      await event.startNotifications();

      this.setStatus("connected");
      this.emitEvent({ event: "hello", deviceId: this.deviceId });
    } catch (e) {
      // the user closing the chooser is a normal "no": go back to idle without an error
      const cancelled = e instanceof DOMException && e.name === "NotFoundError";
      this.device = cancelled ? null : this.device;
      this.setStatus(cancelled ? "idle" : "disconnected");
    }
  }

  disconnect(): void {
    this.device?.removeEventListener("gattserverdisconnected", this.onGattDisconnected);
    if (this.device?.gatt?.connected) this.device.gatt.disconnect();
    this.command = null;
    this.setStatus("idle");
  }

  send(cmd: DeviceCommand): void {
    const bytes = encodeCommand(cmd);
    if (!bytes) {
      this.emitEvent({ event: "error", deviceId: this.deviceId, detail: "unsupported_command" });
      return;
    }
    const c = this.command;
    if (!c || this.status !== "connected") return;
    const write = c.writeValueWithoutResponse ? c.writeValueWithoutResponse(bytes as BufferSource) : c.writeValue(bytes as BufferSource);
    void write.catch(() => this.emitEvent({ event: "error", deviceId: this.deviceId, detail: "write_failed" }));
  }

  subscribe(h: SensorHandlers): () => void {
    this.handlers.add(h);
    h.onStatus?.(this.status);
    return () => this.handlers.delete(h);
  }

  // ── internals ───────────────────────────────────────────────────────────
  private onGattDisconnected = () => {
    this.command = null;
    this.setStatus("disconnected");
  };

  private onData = (ev: Event) => {
    const view = (ev.target as BluetoothRemoteGATTCharacteristic).value;
    if (!view) return;
    const frame = decodeFrame(view);
    if (!frame) {
      if (++this.badFrames === BAD_FRAME_LIMIT) this.emitEvent({ event: "error", deviceId: this.deviceId, detail: "frame_size" });
      return;
    }
    const pkt = toSensorPacket(frame, { deviceId: this.deviceId, ts: this.clock.toEpoch(frame.uptimeMs as number) });
    if (pkt) this.handlers.forEach((h) => h.onPacket?.(pkt));
  };

  private onEvent = (ev: Event) => {
    const view = (ev.target as BluetoothRemoteGATTCharacteristic).value;
    if (!view) return;
    const e = decodeEvent(new Uint8Array(view.buffer, view.byteOffset, view.byteLength), this.deviceId);
    // the adapter already announces the connection itself; the device's own hello would resync zones twice
    if (e && e.event !== "hello") this.emitEvent(e);
  };

  private emitEvent(e: Parameters<NonNullable<SensorHandlers["onEvent"]>>[0]) {
    this.handlers.forEach((h) => h.onEvent?.(e));
  }

  private setStatus(s: SensorStatus) {
    this.status = s;
    this.handlers.forEach((h) => h.onStatus?.(s));
  }
}
