import {
  DeviceEventSchema,
  SensorPacketSchema,
  type DeviceCommand,
} from "@/contracts";
import type { SensorHandlers, SensorPort, SensorStatus } from "@/ports/sensor";

export const DEFAULT_SIM_URL = "ws://localhost:8765";

/** WebSocket client for services/device-sim. Frames are validated against the shared zod contracts. */
export class SimSensorAdapter implements SensorPort {
  readonly kind = "sim" as const;
  private ws: WebSocket | null = null;
  private handlers = new Set<SensorHandlers>();
  private status: SensorStatus = "idle";

  constructor(private url: string = DEFAULT_SIM_URL) {}

  connect(): void {
    if (this.ws) return;
    this.setStatus("connecting");
    let ws: WebSocket;
    try {
      ws = new WebSocket(this.url);
    } catch {
      this.setStatus("disconnected");
      return;
    }
    this.ws = ws;
    ws.onopen = () => this.setStatus("connected");
    ws.onclose = () => {
      if (this.ws === ws) this.ws = null;
      this.setStatus("disconnected");
    };
    ws.onerror = () => ws.close();
    ws.onmessage = (ev) => this.onMessage(ev.data);
  }

  disconnect(): void {
    const ws = this.ws;
    this.ws = null;
    ws?.close();
    this.setStatus("idle");
  }

  send(cmd: DeviceCommand): void {
    if (this.ws?.readyState === WebSocket.OPEN) this.ws.send(JSON.stringify(cmd));
  }

  subscribe(h: SensorHandlers): () => void {
    this.handlers.add(h);
    h.onStatus?.(this.status);
    return () => this.handlers.delete(h);
  }

  private setStatus(s: SensorStatus) {
    this.status = s;
    this.handlers.forEach((h) => h.onStatus?.(s));
  }

  private onMessage(data: unknown) {
    if (typeof data !== "string") return;
    let json: unknown;
    try {
      json = JSON.parse(data);
    } catch {
      return;
    }
    if (json && typeof json === "object" && "event" in json) {
      const e = DeviceEventSchema.safeParse(json);
      if (e.success) this.handlers.forEach((h) => h.onEvent?.(e.data));
      return;
    }
    const p = SensorPacketSchema.safeParse(json);
    if (p.success) this.handlers.forEach((h) => h.onPacket?.(p.data));
    else if (process.env.NODE_ENV !== "production") console.warn("[sensor] dropped invalid packet", p.error.issues[0]);
  }
}
