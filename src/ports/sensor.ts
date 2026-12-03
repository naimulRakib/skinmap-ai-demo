import type { DeviceCommand, DeviceEvent, SensorPacket } from "@/contracts";

export type SensorStatus = "idle" | "connecting" | "connected" | "disconnected";

export interface SensorHandlers {
  onStatus?: (s: SensorStatus) => void;
  onPacket?: (p: SensorPacket) => void;
  onEvent?: (e: DeviceEvent) => void;
}

/**
 * Transport-agnostic skin probe. Implemented by SimSensorAdapter (WebSocket to
 * services/device-sim) now and by a Web Bluetooth adapter for the ESP32 later.
 */
export interface SensorPort {
  readonly kind: "sim" | "ble";
  connect(): void;
  disconnect(): void;
  send(cmd: DeviceCommand): void;
  subscribe(h: SensorHandlers): () => void;
}
