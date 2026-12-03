import { describe, expect, it } from "vitest";
import { SkinStateSchema, type SensorMeasurement, type VisionResult } from "@/contracts";
import { cachedVisionResult } from "@/adapters/vision/analyze";
import { fuseSkinState, MAX_AGE_MS } from "./fuse";
import { skinSignals } from "./signals";

const NOW = 1_800_000_000_000;
const HOUR = 3_600_000;

const meas = (over: Partial<SensorMeasurement> = {}): SensorMeasurement => ({
  deviceId: "d", source: "ble", zone: "leftCheek", startedAt: NOW - 8000, endedAt: NOW - 2000, samples: 25,
  skinTempC: 32.5, ambientTempC: 28, ambientRH: 70, tewl: 8, hydrationAU: 55, ph: 5.0, sebumUgCm2: 90,
  melaninIndex: 20, erythemaIndex: 8, quality: 0.95, ...over,
});
const irritated = (over: Partial<SensorMeasurement> = {}) => meas({ tewl: 28, ph: 6.3, erythemaIndex: 20, hydrationAU: 38, ...over });

const vision = (over: Partial<VisionResult> = {}): VisionResult => ({ ...cachedVisionResult(), ts: NOW, mode: "live", ...over });

describe("fuseSkinState: probe metrics", () => {
  it("is empty and zero-confidence with no data", () => {
    const s = fuseSkinState({ now: NOW, measurements: [] });
    expect(s.sources).toEqual([]);
    expect(s.confidence).toBe(0);
    expect(s.hydration).toBeUndefined();
  });
  it("produces a contract-valid state for healthy skin", () => {
    const s = fuseSkinState({ now: NOW, measurements: [meas()] });
    expect(SkinStateSchema.safeParse(s).success).toBe(true);
    expect(s.hydration).toMatchObject({ level: "normal", source: "sensor" });
    expect(s.barrierStress?.level).toBe("normal");
    expect(s.sensitivity?.level).toBe("normal");
  });
  it("flags barrier stress from alkaline pH + high TEWL and redness from erythema", () => {
    const s = fuseSkinState({ now: NOW, measurements: [irritated()] });
    expect(s.barrierStress?.level).toBe("elevated");
    expect(s.sensitivity?.level).toBe("elevated");
    expect(s.hydration?.level).toBe("normal");
  });
  it("a single elevated component (pH only) is enough for barrier stress", () => {
    const s = fuseSkinState({ now: NOW, measurements: [meas({ ph: 6.4, tewl: undefined })] });
    expect(s.barrierStress?.level).toBe("elevated");
  });
  it("labels simulator data as simulated, never as sensor", () => {
    const s = fuseSkinState({ now: NOW, measurements: [meas({ source: "sim" })] });
    expect(s.hydration?.source).toBe("simulated");
    expect(s.sources).toContain("simulated");
    expect(s.sources).not.toContain("sensor");
  });
  it("uses the latest measurement per zone and averages across zones", () => {
    const s = fuseSkinState({
      now: NOW,
      measurements: [
        meas({ zone: "leftCheek", hydrationAU: 20, endedAt: NOW - 10 * HOUR }),   // superseded
        meas({ zone: "leftCheek", hydrationAU: 60, endedAt: NOW - 1 * HOUR }),
        meas({ zone: "chin", hydrationAU: 40, endedAt: NOW - 1 * HOUR }),
      ],
    });
    expect(s.hydration!.value).toBeGreaterThan(45);
    expect(s.hydration!.value).toBeLessThan(55);
  });
});

describe("fuseSkinState: freshness and confidence", () => {
  it("drops measurements older than the max age", () => {
    const s = fuseSkinState({ now: NOW, measurements: [meas({ endedAt: NOW - MAX_AGE_MS - 1 })] });
    expect(s.hydration).toBeUndefined();
  });
  it("older data is less confident than fresh data", () => {
    const fresh = fuseSkinState({ now: NOW, measurements: [meas()] });
    const old = fuseSkinState({ now: NOW, measurements: [meas({ endedAt: NOW - 30 * HOUR })] });
    expect(old.hydration!.confidence).toBeLessThan(fresh.hydration!.confidence);
  });
  it("noisy measurements are less confident", () => {
    const good = fuseSkinState({ now: NOW, measurements: [meas({ quality: 0.95 })] });
    const bad = fuseSkinState({ now: NOW, measurements: [meas({ quality: 0.3 })] });
    expect(bad.confidence).toBeLessThan(good.confidence);
  });
});

describe("fuseSkinState: camera never invents probe-only metrics", () => {
  it("camera alone yields no hydration or barrier stress", () => {
    const s = fuseSkinState({ now: NOW, measurements: [], vision: vision() });
    expect(s.hydration).toBeUndefined();
    expect(s.barrierStress).toBeUndefined();
    expect(s.pigmentation?.source).toBe("camera");
  });
  it("camera-only oiliness comes from shine and is labelled camera with reduced confidence", () => {
    const v = vision();
    const hot = { ...v, regions: v.regions.map((r) => ({ ...r, shineIdx: 0.2 })) };
    const s = fuseSkinState({ now: NOW, measurements: [], vision: hot });
    expect(s.oiliness?.source).toBe("camera");
    expect(s.oiliness!.confidence).toBeLessThan(0.75);
  });
  it("a cached demo scan is labelled simulated and discounted", () => {
    const s = fuseSkinState({ now: NOW, measurements: [], vision: { ...vision(), mode: "cached" } });
    expect(s.pigmentation?.source).toBe("simulated");
    const live = fuseSkinState({ now: NOW, measurements: [], vision: vision() });
    expect(s.pigmentation!.confidence).toBeLessThan(live.pigmentation!.confidence);
  });
  it("a poor-quality scan lowers camera confidence", () => {
    const v = vision();
    const poor = fuseSkinState({ now: NOW, measurements: [], vision: { ...v, quality: { ...v.quality, ok: false, reasons: ["blurry"] } } });
    const good = fuseSkinState({ now: NOW, measurements: [], vision: v });
    expect(poor.pigmentation!.confidence).toBeLessThan(good.pigmentation!.confidence);
  });
  it("acne load is absent until a detector has run, then counts the lesions the service returned", () => {
    expect(fuseSkinState({ now: NOW, measurements: [], vision: vision() }).acneLoad).toBeUndefined();
    const lesion = (conf: number) => ({ bbox: [0, 0, 0.1, 0.1] as [number, number, number, number], cls: "other" as const, conf });
    const withLesions = (n: number) => {
      const v = vision();
      return { ...v, regions: v.regions.map((r, i) => ({ ...r, acneLesions: i === 0 ? Array.from({ length: n }, () => lesion(0.35)) : [] })) };
    };
    const few = fuseSkinState({ now: NOW, measurements: [], vision: withLesions(3) }).acneLoad!;
    expect(few).toMatchObject({ value: 6, level: "normal" });          // low-confidence lesions still count: the service thresholds
    const many = fuseSkinState({ now: NOW, measurements: [], vision: withLesions(12) }).acneLoad!;
    expect(many).toMatchObject({ value: 24, level: "elevated" });
    expect(fuseSkinState({ now: NOW, measurements: [], vision: withLesions(0) }).acneLoad).toMatchObject({ value: 0, level: "normal" });
  });
  it("prefers the whole-face acne count over the per-region lesions", () => {
    const v = vision();
    const lesion = { bbox: [0, 0, 0.1, 0.1] as [number, number, number, number], cls: "other" as const, conf: 0.5 };
    const r = fuseSkinState({ now: NOW, measurements: [], vision: { ...v, regions: v.regions.map((g) => ({ ...g, acneLesions: [] })), faceAcne: { count: 9, lesions: Array(9).fill(lesion) } } });
    expect(r.acneLoad).toMatchObject({ value: 18, level: "elevated" });
  });
  it("never fuses the experimental wrinkle model", () => {
    const v = vision();
    const wrinkled = { ...v, models: { wrinkle: { version: "x", experimental: true } }, regions: v.regions.map((r) => ({ ...r, wrinkleDensity: 0.9 })) };
    const a = fuseSkinState({ now: NOW, measurements: [], vision: v });
    const b = fuseSkinState({ now: NOW, measurements: [], vision: wrinkled });
    expect(b).toEqual(a);
  });
});

describe("fuseSkinState: fusing sources", () => {
  it("sensor sebum dominates camera shine and the result is fused", () => {
    const v = vision();
    const s = fuseSkinState({ now: NOW, measurements: [meas({ sebumUgCm2: 200 })], vision: v });
    expect(s.oiliness?.level).toBe("elevated");
    expect(s.oiliness?.source).toBe("fused");
  });
  it("self-reported irritation alone is labelled self_report; with the probe it is fused", () => {
    expect(fuseSkinState({ now: NOW, measurements: [], irritationLevel: 3 }).sensitivity).toMatchObject({ source: "self_report", level: "elevated" });
    expect(fuseSkinState({ now: NOW, measurements: [meas()], irritationLevel: 3 }).sensitivity?.source).toBe("fused");
  });
  it("an elevated probe erythema is not averaged away by a self-reported zero", () => {
    const s = fuseSkinState({ now: NOW, measurements: [irritated()], irritationLevel: 0 });
    expect(s.sensitivity?.level).toBe("elevated");
    expect(s.sensitivity!.value).toBeLessThan(60); // the blended score still reflects the user's report
  });
  it("environment falls back to the probe's ambient reading", () => {
    expect(fuseSkinState({ now: NOW, measurements: [meas()] }).environment).toEqual({ tempC: 28, humidityPct: 70 });
    expect(fuseSkinState({ now: NOW, measurements: [meas()], environment: { tempC: 33, humidityPct: 80, uvIndex: 7 } }).environment?.uvIndex).toBe(7);
  });
});

describe("skinSignals", () => {
  it("is undefined without barrier/sensitivity data", () => {
    expect(skinSignals(undefined)).toBeUndefined();
    expect(skinSignals(fuseSkinState({ now: NOW, measurements: [] }))).toBeUndefined();
  });
  it("is quiet for healthy skin and loud for irritated skin", () => {
    expect(skinSignals(fuseSkinState({ now: NOW, measurements: [meas()] }))).toMatchObject({ barrierStress: false, sensitivityHigh: false });
    expect(skinSignals(fuseSkinState({ now: NOW, measurements: [irritated()] }))).toMatchObject({ barrierStress: true, sensitivityHigh: true });
  });
  it("ignores low-confidence readings", () => {
    const s = fuseSkinState({ now: NOW, measurements: [irritated({ quality: 0.05 })] });
    expect(skinSignals(s)).toMatchObject({ barrierStress: false, sensitivityHigh: false });
  });
  it("self-report alone never sets sensitivityHigh (the irritation rules own that)", () => {
    expect(skinSignals(fuseSkinState({ now: NOW, measurements: [], irritationLevel: 3 }))?.sensitivityHigh).toBe(false);
  });
});
