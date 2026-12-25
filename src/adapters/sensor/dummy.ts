import type { DeviceCommand } from "@/contracts";
import { DUMMY_SCENARIOS, DummyProbe, type DummyScenario } from "@/core/sensor/dummy-probe";
import type { SensorHandlers, SensorPort, SensorStatus } from "@/ports/sensor";
import { SimSensorAdapter } from "./sim";

const RATE_MS = 200;

/** In-browser dummy probe behind the same port as the real one. */
export class DummySensorAdapter implements SensorPort {
  readonly kind = "sim" as const;
  private probe = new DummyProbe();
  private handlers = new Set<SensorHandlers>();
  private timer: ReturnType<typeof setInterval> | null = null;
  private status: SensorStatus = "idle";
  private t0 = 0;

  private t = () => (Date.now() - this.t0) / 1000;
  private hello = () => this.handlers.forEach((h) => h.onEvent?.({ event: "hello", deviceId: "dummy-001", scenario: this.probe.scenario, scenarios: DUMMY_SCENARIOS }));

  connect(): void {
    if (this.timer) return;
    this.t0 = Date.now();
    this.probe.set({}, 0);
    this.setStatus("connected");
    this.hello();
    this.timer = setInterval(() => {
      const p = this.probe.next(this.t(), Date.now());
      this.handlers.forEach((h) => h.onPacket?.(p));
    }, RATE_MS);
  }
  disconnect(): void {
    if (this.timer) clearInterval(this.timer);
    this.timer = null;
    this.setStatus("idle");
  }
  send(cmd: DeviceCommand): void {
    if (cmd.cmd === "setZone") this.probe.set({ zone: cmd.zone }, this.t());
    if (cmd.cmd === "setScenario" && (DUMMY_SCENARIOS as string[]).includes(cmd.scenario)) {
      this.probe.set({ scenario: cmd.scenario as DummyScenario }, this.t());
      this.handlers.forEach((h) => h.onEvent?.({ event: "ack", deviceId: "dummy-001", scenario: cmd.scenario }));
    }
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
}

/** The Python simulator when it is running, otherwise the in-browser dummy probe. */
export class AutoSimAdapter implements SensorPort {
  readonly kind = "sim" as const;
  private active: SensorPort;
  private unsub: (() => void) | null = null;
  private handlers = new Set<SensorHandlers>();
  private status: SensorStatus = "idle";

  constructor(url: string, private sim: SensorPort = new SimSensorAdapter(url), private dummy: SensorPort = new DummySensorAdapter()) {
    this.active = sim;
  }
  private use(port: SensorPort) {
    this.unsub?.();
    this.active = port;
    this.unsub = port.subscribe({
      onStatus: (s) => {
        if (port === this.sim && s === "disconnected") {
          this.use(this.dummy);
          this.dummy.connect();
          return;
        }
        this.status = s;
        this.handlers.forEach((h) => h.onStatus?.(s));
      },
      onPacket: (p) => this.handlers.forEach((h) => h.onPacket?.(p)),
      onEvent: (e) => this.handlers.forEach((h) => h.onEvent?.(e)),
    });
  }
  connect(): void {
    this.use(this.sim);
    this.sim.connect();
  }
  disconnect(): void {
    this.unsub?.();
    this.unsub = null;
    this.sim.disconnect();
    this.dummy.disconnect();
    this.status = "idle";
    this.handlers.forEach((h) => h.onStatus?.("idle"));
  }
  send(cmd: DeviceCommand): void { this.active.send(cmd); }
  subscribe(h: SensorHandlers): () => void {
    this.handlers.add(h);
    h.onStatus?.(this.status);
    return () => this.handlers.delete(h);
  }
}
