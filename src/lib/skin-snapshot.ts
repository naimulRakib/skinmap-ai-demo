import { repository } from "@/adapters/store/repository";
import { clock } from "@/adapters/clock/demo";
import type { AiContext, SensorMeasurement, SkinState, VisionResult } from "@/contracts";
import { buildDecisionContext } from "@/core/decision/context";
import { decide } from "@/core/decision/engine";
import type { DecisionContext, EngineResult } from "@/core/decision/types";
import { fuseSkinState } from "@/core/fusion/fuse";
import { scanEvidence, seededEvidence, type ScanEvidence } from "@/core/scan/evidence";
import { addDays, localDay } from "@/core/routine/today";
import { skinSignals, type SkinSignals } from "@/core/fusion/signals";
import type { CheckIn, Profile, RoutinePlan } from "@/db/schema";
import { useSensorStore } from "@/store/sensor-store";
import { useVisionStore } from "@/store/vision-store";
import { useWeatherStore } from "@/store/weather-store";
import { useAppStore } from "@/store/app-store";

export interface SkinSnapshot {
  skin: SkinState;
  signals?: SkinSignals;
  decisionContext: DecisionContext;
  result: EngineResult;
  aiContext: AiContext;
}

export interface SnapshotInput {
  checkIns: CheckIn[];
  plan: RoutinePlan | null;
  /** demo clock "today": drives routine-change age */
  today: Date;
  /** real time: probe readings age in real time, not demo time */
  now: number;
  profile: Profile | null;
  measurements: SensorMeasurement[];
  vision: VisionResult | null;
  /** city weather for the current hour; without it the probe's ambient reading is used */
  scans?: ScanEvidence;
  environment?: { tempC: number; humidityPct: number; uvIndex?: number } | null;
}

export function latestIrritation(checkIns: CheckIn[]): 0 | 1 | 2 | 3 | null {
  if (checkIns.length === 0) return null;
  return [...checkIns].sort((a, b) => new Date(b.date).getTime() - new Date(a.date).getTime())[0].irritationLevel;
}

/** Pure: fuse -> signals -> decision -> AI context. */
export function computeSkinSnapshot(i: SnapshotInput): SkinSnapshot {
  const skin = fuseSkinState({ now: i.now, measurements: i.measurements, vision: i.vision, irritationLevel: latestIrritation(i.checkIns), environment: i.environment });
  const signals = skinSignals(skin);
  const decisionContext = buildDecisionContext({ checkIns: i.checkIns, plan: i.plan, today: i.today, skin: signals, ...i.scans });
  const result = decide(decisionContext);
  const aiContext: AiContext = {
    skin: skin.sources.length ? skin : null,
    // without a routine plan there is nothing to base a decision on (e.g. data not loaded yet): don't claim one
    decision: i.plan ? { state: result.state, reasons: result.reasons.slice(0, 6), routineChange: result.routineChange } : null,
    profile: i.profile ? { skinTendency: i.profile.skinTendency, mainConcern: i.profile.mainConcern?.slice(0, 60) || null } : null,
  };
  return { skin, signals, decisionContext, result, aiContext };
}

/** Only a real forecast counts as an environment reading; the dummy one stays out of the skin state. */
function currentWeather() {
  const w = useWeatherStore.getState().weather;
  if (w?.source !== "live") return null;
  const h = w.hours[clock.now().getHours()];
  return { tempC: h.tempC, humidityPct: h.humidityPct, uvIndex: h.uv };
}

/** Reads the repository + stores, then computes. Client-side only. */
export async function loadSkinSnapshot(): Promise<SkinSnapshot> {
  const [recent, plan, seeded] = await Promise.all([repository.getRecentCheckIns(7), repository.getRoutinePlan(), repository.getRecentScans(20)]);
  const profile = useAppStore.getState().profile;
  const today = clock.today();
  // "7 days" means days, not the last 7 check-ins, which can be months old for someone who took a break
  const from = addDays(localDay(today), -6);
  const checkIns = profile && !profile.isSynthetic ? recent.filter((c) => localDay(c.date) >= from) : recent;
  const own = useVisionStore.getState().results;
  return computeSkinSnapshot({
    checkIns,
    // a demo persona keeps its story until someone has made two scans of their own
    scans: profile?.isSynthetic && own.length < 2 ? seededEvidence(seeded.map((s) => s.scan), today.getTime()) : scanEvidence(own, Date.now()),
    plan,
    today,
    now: Date.now(),
    profile,
    measurements: useSensorStore.getState().measurements,
    vision: own[0] ?? null,
    environment: currentWeather(),
  });
}
