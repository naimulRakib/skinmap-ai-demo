"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import type { DeviceCommand, DeviceEvent, SensorPacket, SensorZone } from "@/contracts";
import { BleSensorAdapter } from "@/adapters/sensor/ble";
import { AutoSimAdapter } from "@/adapters/sensor/dummy";
import { DEFAULT_SIM_URL } from "@/adapters/sensor/sim";
import { MeasurementCollector } from "@/core/sensor/collector";
import type { SensorPort, SensorStatus } from "@/ports/sensor";
import { useSensorStore } from "@/store/sensor-store";

export type SensorSource = "sim" | "ble";
export type CalibrationProbe = Extract<DeviceCommand, { cmd: "calibrate" }>["probe"];
/** Something the probe told us that the user should see (calibration done, a fault, ...). */
export interface DeviceNotice {
  kind: "calibrated" | "error";
  detail?: string;
}

export interface UseSensor {
  source: SensorSource;
  /** Web Bluetooth exists in this browser (Chrome/Edge; not iOS Safari / Firefox) */
  bleSupported: boolean;
  status: SensorStatus;
  packet: SensorPacket | null;
  deviceName: string | null;
  scenario: string | null;
  scenarios: string[];
  zone: SensorZone;
  notice: DeviceNotice | null;
  /** null when idle, 0..1 while measuring */
  progress: number | null;
  setSource: (s: SensorSource) => void;
  /** BLE: opens the device chooser, so it must be called from a click handler */
  connect: () => void;
  setZone: (z: SensorZone) => void;
  setScenario: (s: string) => void;
  calibrate: (p: CalibrationProbe) => void;
  startMeasurement: () => void;
  cancelMeasurement: () => void;
  reconnect: () => void;
}

export function useSensor(): UseSensor {
  const [source, setSourceState] = useState<SensorSource>("sim");
  const [bleSupported, setBleSupported] = useState(false);
  const [status, setStatus] = useState<SensorStatus>("idle");
  const [packet, setPacket] = useState<SensorPacket | null>(null);
  const [deviceName, setDeviceName] = useState<string | null>(null);
  const [scenario, setScenarioState] = useState<string | null>(null);
  const [scenarios, setScenarios] = useState<string[]>([]);
  const [zone, setZoneState] = useState<SensorZone>("leftCheek");
  const [notice, setNotice] = useState<DeviceNotice | null>(null);
  const [progress, setProgress] = useState<number | null>(null);
  const portRef = useRef<SensorPort | null>(null);
  const collectorRef = useRef<MeasurementCollector | null>(null);
  const zoneRef = useRef<SensorZone>("leftCheek");
  const addMeasurement = useSensorStore((s) => s.addMeasurement);

  useEffect(() => {
    // feature-detect after mount (navigator does not exist during SSR)
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setBleSupported(BleSensorAdapter.isSupported());
  }, []);

  useEffect(() => {
    const port: SensorPort = source === "ble" ? new BleSensorAdapter() : new AutoSimAdapter(process.env.NEXT_PUBLIC_SIM_URL ?? DEFAULT_SIM_URL);
    portRef.current = port;
    const unsub = port.subscribe({
      onStatus: (s) => {
        setStatus(s);
        if (s !== "connected") {
          collectorRef.current = null;
          setProgress(null);
        }
      },
      onPacket: (p) => {
        setPacket(p);
        const c = collectorRef.current;
        if (!c) return;
        const u = c.push(p);
        setProgress(u.progress);
        if (u.done) {
          addMeasurement(u.done);
          collectorRef.current = null;
          setProgress(null);
        }
      },
      onEvent: (e: DeviceEvent) => {
        if (e.scenario) setScenarioState(e.scenario);
        if (e.scenarios) setScenarios(e.scenarios);
        if (e.deviceId) setDeviceName(e.deviceId);
        if (e.event === "calibrated" || e.event === "error") setNotice({ kind: e.event, detail: e.detail });
        // a (re)connected probe starts at its default zone; resync it with the UI
        if (e.event === "hello") port.send({ cmd: "setZone", zone: zoneRef.current });
      },
    });
    if (source === "sim") port.connect(); // BLE needs a user gesture, so it connects from `connect()`
    return () => {
      unsub();
      port.disconnect();
      portRef.current = null;
      collectorRef.current = null;
    };
  }, [source, addMeasurement]);

  const cancelMeasurement = useCallback(() => {
    collectorRef.current = null;
    setProgress(null);
  }, []);

  const setSource = useCallback((s: SensorSource) => {
    // reset in the handler (not the effect) so stale readings from the other source never linger
    setPacket(null);
    setStatus("idle");
    setDeviceName(null);
    setScenarios([]);
    setScenarioState(null);
    setNotice(null);
    setProgress(null);
    setSourceState(s);
  }, []);

  const connect = useCallback(() => {
    setNotice(null);
    portRef.current?.connect();
  }, []);

  const setZone = useCallback((z: SensorZone) => {
    cancelMeasurement();
    zoneRef.current = z;
    setZoneState(z);
    portRef.current?.send({ cmd: "setZone", zone: z });
  }, [cancelMeasurement]);

  const setScenario = useCallback((s: string) => {
    cancelMeasurement();
    portRef.current?.send({ cmd: "setScenario", scenario: s });
  }, [cancelMeasurement]);

  const calibrate = useCallback((p: CalibrationProbe) => {
    setNotice(null);
    portRef.current?.send({ cmd: "calibrate", probe: p });
  }, []);

  const startMeasurement = useCallback(() => {
    collectorRef.current = new MeasurementCollector();
    setProgress(0);
  }, []);

  const reconnect = useCallback(() => {
    const port = portRef.current;
    if (!port) return;
    if (port.kind === "sim") port.disconnect();
    port.connect();
  }, []);

  return {
    source, bleSupported, status, packet, deviceName, scenario, scenarios, zone, notice, progress,
    setSource, connect, setZone, setScenario, calibrate, startMeasurement, cancelMeasurement, reconnect,
  };
}
