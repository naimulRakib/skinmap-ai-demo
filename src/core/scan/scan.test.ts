import { describe, it, expect } from "vitest";
import { readFileSync } from "node:fs";
import { estimatePose, faceFill, cropRect, laplacianVariance, assessQuality, toGray, meanOf, eyeWhite } from "./quality";
import { FACE_REGIONS, REGION_NAMES, regionPoints, type Pt } from "./regions";

const fixture = JSON.parse(
  readFileSync(new URL("../../../services/vision/tests/fixtures/portrait_landmarks.json", import.meta.url), "utf8"),
) as { points: [number, number][] };
const lm: Pt[] = fixture.points.map(([x, y]) => ({ x, y }));

describe("regions", () => {
  it("defines the five zones the sensor page also uses", () => {
    expect([...REGION_NAMES].sort()).toEqual(["chin", "forehead", "leftCheek", "nose", "rightCheek"]);
  });
  it("only references valid 478-point landmark indices", () => {
    for (const idx of Object.values(FACE_REGIONS)) for (const i of idx) expect(i >= 0 && i < 478).toBe(true);
  });
  it("resolves polygons from landmarks", () => {
    expect(regionPoints(lm, "chin")).toHaveLength(FACE_REGIONS.chin.length);
  });
});

describe("pose parity with services/vision (frontal portrait)", () => {
  it("is near zero for a frontal face and flags a turned one", () => {
    const { yaw, pitch } = estimatePose(lm);
    expect(Math.abs(yaw)).toBeLessThan(10);
    expect(Math.abs(pitch)).toBeLessThan(10);
    expect(yaw).toBeCloseTo(3.97, 1); // value printed by the Python implementation
    const turned = lm.map((p, i) => (i === 1 ? { ...p, x: p.x + 0.08 } : p)); // nose tip shifted sideways
    expect(Math.abs(estimatePose(turned).yaw)).toBeGreaterThan(20);
  });
});

describe("geometry", () => {
  it("computes fill and a clamped crop", () => {
    expect(faceFill(lm)).toBeGreaterThan(0.03);
    const r = cropRect(lm, 820, 1024, 0.2);
    expect(r.x).toBeGreaterThanOrEqual(0);
    expect(r.x + r.w).toBeLessThanOrEqual(820);
    expect(r.y + r.h).toBeLessThanOrEqual(1024);
  });
});

describe("blur metric", () => {
  const W = 64, H = 64;
  const noise = (seed: number) => { let s = seed; return () => ((s = (s * 1664525 + 1013904223) >>> 0) / 4294967296) * 255; };
  it("is higher for sharp content than for its blurred version", () => {
    const rnd = noise(1);
    const sharp = new Float32Array(W * H).map(() => rnd());
    const blurred = new Float32Array(W * H);
    for (let y = 1; y < H - 1; y++) for (let x = 1; x < W - 1; x++) {
      let a = 0; for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) a += sharp[(y + dy) * W + x + dx];
      blurred[y * W + x] = a / 9;
    }
    expect(laplacianVariance(sharp, W, H)).toBeGreaterThan(laplacianVariance(blurred, W, H) * 5);
    expect(laplacianVariance(new Float32Array(W * H).fill(100), W, H)).toBe(0);
  });
  it("luma conversion", () => {
    expect(meanOf(toGray(new Uint8ClampedArray([255, 255, 255, 255, 0, 0, 0, 255])))).toBeCloseTo(127.5, 1);
  });
});

it("a face that fills the visible part of a wide laptop picture is close enough", () => {
  const oval: Pt[] = [{ x: 0.35, y: 0.12 }, { x: 0.65, y: 0.88 }] as Pt[]; // 384 x 547 px of 1280 x 720
  expect(faceFill(oval)).toBeCloseTo(0.228);
  expect(faceFill(oval, 1280, 720)).toBeCloseTo(0.54, 1);
  expect(faceFill(oval, 720, 1280)).toBeCloseTo(0.228); // phones are unchanged
});

describe("assessQuality", () => {
  const good = { hasFace: true, blur: 400, brightness: 140, yaw: 2, pitch: 1, fill: 0.4 };
  it("passes a good frame", () => expect(assessQuality(good)).toEqual({ ok: true, reasons: [] }));
  it("judges light by the eyes, so dark skin in good light passes and a dark room does not", () => {
    expect(assessQuality({ ...good, brightness: 50, eyeWhite: 190 }).ok).toBe(true);
    expect(assessQuality({ ...good, brightness: 50, eyeWhite: 70 }).reasons).toContain("too_dark");
    expect(assessQuality({ ...good, brightness: 15, eyeWhite: 190 }).reasons).toContain("too_dark");
    const gray = new Uint8Array(100 * 100).fill(40);
    const at = (i: number) => ({ x: { 33: 10, 133: 30, 263: 90, 362: 70 }[i] ?? 20, y: { 159: 40, 145: 48, 386: 40, 374: 48 }[i] ?? 44 });
    for (let y = 40; y <= 48; y++) for (const x of [12, 13, 14, 26, 27, 72, 73, 86, 87]) gray[y * 100 + x] = 200;
    expect(eyeWhite(gray, 100, 100, at)).toBe(200);
  });
  it("reports each problem", () => {
    expect(assessQuality({ ...good, hasFace: false }).reasons).toEqual(["no_face"]);
    expect(assessQuality({ ...good, blur: 20 }).reasons).toContain("blurry");
    expect(assessQuality({ ...good, brightness: 40 }).reasons).toContain("too_dark");
    expect(assessQuality({ ...good, brightness: 250 }).reasons).toContain("too_bright");
    expect(assessQuality({ ...good, yaw: 35 }).reasons).toContain("off_angle");
    expect(assessQuality({ ...good, fill: 0.1 }).reasons).toContain("too_far");
  });
});
