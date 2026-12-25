import type { SensorPacket, SensorZone, Spectral } from "@/contracts";

/**
 * Dummy skin probe that runs in the browser: same scenarios, zone factors and optics as services/device-sim
 * (scenarios.py, physics.py), so the app works without Python. Always reports source "sim".
 */
const SC = {
  balanced: { hyd: 55, ph: 5.0, tewl: 9, sebum: 90, mel: 0.45, hb: 0.2, skin: 32.5, amb: 25, rh: 55 },
  oily_tzone: { hyd: 50, ph: 5.3, tewl: 11, sebum: 150, mel: 0.45, hb: 0.22, skin: 33.0, amb: 28, rh: 65 },
  dehydrated: { hyd: 26, ph: 5.7, tewl: 24, sebum: 45, mel: 0.45, hb: 0.24, skin: 32.0, amb: 22, rh: 35 },
  irritated: { hyd: 38, ph: 6.3, tewl: 30, sebum: 70, mel: 0.45, hb: 0.5, skin: 33.6, amb: 26, rh: 50 },
  humid_dhaka: { hyd: 58, ph: 5.1, tewl: 6, sebum: 140, mel: 0.55, hb: 0.22, skin: 34.0, amb: 33, rh: 82 },
} as const;
export type DummyScenario = keyof typeof SC;
export const DUMMY_SCENARIOS = Object.keys(SC) as DummyScenario[];

const ZONE: Record<SensorZone, { sebum: number; hyd: number; tewl: number; hb: number; temp: number }> = {
  forehead: { sebum: 1.35, hyd: 0.95, tewl: 1, hb: 0.95, temp: 0 },
  nose: { sebum: 1.55, hyd: 0.9, tewl: 1.05, hb: 1.15, temp: -0.6 },
  leftCheek: { sebum: 0.75, hyd: 1.05, tewl: 0.95, hb: 1.2, temp: 0 },
  rightCheek: { sebum: 0.75, hyd: 1.05, tewl: 0.95, hb: 1.2, temp: 0 },
  chin: { sebum: 1.1, hyd: 0.98, tewl: 1, hb: 1, temp: -0.3 },
};
const MEL_K: Spectral = { f415: 1.6, f445: 1.35, f480: 1.1, f515: 0.9, f555: 0.75, f590: 0.6, f630: 0.45, f680: 0.35, clear: 0.8, nir: 0.2 };
const HB_K: Spectral = { f415: 1.2, f445: 0.4, f480: 0.3, f515: 0.55, f555: 0.9, f590: 0.8, f630: 0.1, f680: 0.05, clear: 0.35, nir: 0.02 };
const SCATTER = 0.75;
const APPROACH_S = 1.5;

const clamp = (v: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, v));
const rd = (v: number, d: number) => Math.round(v * 10 ** d) / 10 ** d;

export class DummyProbe {
  scenario: DummyScenario = "humid_dhaka";
  zone: SensorZone = "leftCheek";
  private seq = 0;
  private placedAt = 0;

  constructor(private random: () => number = Math.random) {}

  /** scenario / zone change: the probe is lifted and put down again */
  set(o: { scenario?: DummyScenario; zone?: SensorZone }, t: number) {
    Object.assign(this, o);
    this.placedAt = t;
  }

  /** t = seconds since the session started */
  next(t: number, ts: number): SensorPacket {
    const s = SC[this.scenario], z = ZONE[this.zone];
    const age = t - this.placedAt - APPROACH_S;
    const contact = age >= 0;
    const n = (sd: number) => (this.random() + this.random() + this.random() - 1.5) * 2 * sd; // ~normal, sd as given
    const settle = (target: number, start: number, tau: number) => target + (start - target) * Math.exp(-age / tau);
    const spectral = Object.fromEntries((Object.keys(MEL_K) as (keyof Spectral)[]).map((c) => {
      const v = contact ? SCATTER * Math.exp(-(MEL_K[c] * s.mel + HB_K[c] * s.hb * z.hb)) : 0.03;
      return [c, rd(clamp(v + n(contact ? 0.004 : 0.002), 0, 1.5), 4)];
    })) as Spectral;
    const base = {
      v: 1 as const, deviceId: "dummy-001", seq: this.seq++, ts, source: "sim" as const, zone: this.zone, contact,
      ambientTempC: rd(s.amb + n(0.1), 2), ambientRH: rd(clamp(s.rh + n(0.3), 0, 100), 1), batteryPct: 92, fw: "dummy-0.1", spectral,
    };
    if (!contact) return { ...base, skinTempC: rd(clamp(s.amb + 1, 15, 45), 2), hydrationAU: rd(Math.max(0, 1.5 + n(0.4)), 1) };
    const log = (v: number) => 100 * Math.log10(Math.max(v, 1e-4));
    const mi = Math.max(0, -log(spectral.f680));
    const cross = ((MEL_K.f555 - MEL_K.f630) / MEL_K.f680) * (mi + log(SCATTER));
    return {
      ...base,
      skinTempC: rd(clamp(settle(s.skin + z.temp, s.amb, 2) + n(0.05), 15, 45), 2),
      hydrationAU: rd(clamp(settle(s.hyd * z.hyd, 2, 0.8) + n(0.6), 0, 120), 1),
      ph: rd(clamp(settle(s.ph, 7, 3) + n(0.02), 3, 9), 2),
      tewl: rd(clamp(settle(s.tewl * z.tewl, 0, 4) + n(0.3), 0, 150), 1),
      sebumUgCm2: rd(clamp(settle(s.sebum * z.sebum, 0, 1.5) + n(2), 0, 400), 1),
      melaninIndex: rd(mi, 1),
      erythemaIndex: rd(clamp(log(spectral.f630) - log(spectral.f555) - cross, 0, 999), 1),
    };
  }
}
