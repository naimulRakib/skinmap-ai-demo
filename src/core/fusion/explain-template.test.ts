import { describe, expect, it } from "vitest";
import { validateText } from "@/core/safety/gate";
import { fuseSkinState } from "./fuse";
import { templateExplain } from "./explain-template";
import { DECISION_STATES, type AiContext, type SensorMeasurement } from "@/contracts";
import { cachedVisionResult } from "@/adapters/vision/analyze";

const NOW = 1_800_000_000_000;
const m = (o: Partial<SensorMeasurement> = {}): SensorMeasurement => ({
  deviceId: "d", source: "sim", zone: "chin", startedAt: NOW - 9000, endedAt: NOW - 1000, samples: 25, skinTempC: 32, ambientTempC: 28,
  ambientRH: 70, tewl: 8, hydrationAU: 55, ph: 5, sebumUgCm2: 90, erythemaIndex: 8, quality: 0.9, ...o,
});
const ctx = (skin: AiContext["skin"], state?: (typeof DECISION_STATES)[number]): AiContext => ({
  skin, profile: null, decision: state ? { state, reasons: [], routineChange: "none" } : null,
});

describe("templateExplain", () => {
  const cases: [string, AiContext["skin"]][] = [
    ["healthy", fuseSkinState({ now: NOW, measurements: [m()] })],
    ["dehydrated", fuseSkinState({ now: NOW, measurements: [m({ hydrationAU: 25, tewl: 24, ph: 5.7 })] })],
    ["irritated", fuseSkinState({ now: NOW, measurements: [m({ tewl: 30, ph: 6.3, erythemaIndex: 22, hydrationAU: 38 })], irritationLevel: 2 })],
    ["oily", fuseSkinState({ now: NOW, measurements: [m({ sebumUgCm2: 220 })] })],
    ["everything", fuseSkinState({ now: NOW, measurements: [m({ tewl: 30, ph: 6.3, erythemaIndex: 22, hydrationAU: 20, sebumUgCm2: 220 })], vision: { ...cachedVisionResult(), ts: NOW }, irritationLevel: 3 })],
  ];
  for (const [name, skin] of cases) {
    for (const state of [undefined, ...DECISION_STATES]) {
      it(`passes the safety gate: ${name} / ${state ?? "no decision"}`, () => {
        const text = templateExplain(ctx(skin, state));
        expect(validateText(text)).toEqual({ pass: true });
      });
    }
  }
  it("says so when there is no data", () => {
    expect(templateExplain(ctx(null))).toContain("এখনো");
    expect(templateExplain(ctx(fuseSkinState({ now: NOW, measurements: [] })))).toContain("এখনো");
  });
  it("labels simulated data and mentions the main issue first", () => {
    const text = templateExplain(ctx(cases[2][1], "CORAL_REVIEW"));
    expect(text).toContain("সিমুলেটেড");
    expect(text.indexOf("সুরক্ষা")).toBeLessThan(text.indexOf("আর্দ্রতা") === -1 ? 9999 : text.indexOf("আর্দ্রতা") + 1);
    expect(text).toContain("চর্মরোগ বিশেষজ্ঞ");
  });
});
