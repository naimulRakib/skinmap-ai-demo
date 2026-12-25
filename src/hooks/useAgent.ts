"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { usePathname } from "next/navigation";
import { clock } from "@/adapters/clock/demo";
import { repository } from "@/adapters/store/repository";
import { buildSchedule, type AgentTask, type DaySchedule } from "@/core/agent/schedule";
import { minutesOf } from "@/core/agent/time";
import { localDay } from "@/core/routine/today";
import type { RoutinePlan } from "@/db/schema";
import { setStepsDone } from "@/lib/complete-steps";
import { loadSkinSnapshot, type SkinSnapshot } from "@/lib/skin-snapshot";
import { emptyDay, useAgentStore } from "@/store/agent-store";
import { useRoutineLog } from "@/store/routine-log-store";
import { useSensorStore } from "@/store/sensor-store";
import { useVisionStore } from "@/store/vision-store";
import { useWeatherStore } from "@/store/weather-store";
import type { CheckIn } from "@/db/schema";

const EMPTY: DaySchedule = { tasks: [], held: [] };

/** Today's live schedule: recomputed every 20 s and whenever the routine, ticks, skin state, weather or settings change. */
export function useAgent() {
  const { premium, prefs, custom, today: log } = useAgentStore();
  const weather = useWeatherStore((s) => s.weather);
  const doneLog = useRoutineLog((s) => s.done);
  const sensorCount = useSensorStore((s) => s.measurements.length);
  const visionCount = useVisionStore((s) => s.results.length);
  const pathname = usePathname(); // check-ins and accepted doctor advice live in memory: reload after navigation
  const [now, setNow] = useState(() => clock.now());
  const [data, setData] = useState<{ plan: RoutinePlan | null; checkIns: CheckIn[]; snap: SkinSnapshot | null } | null>(null);

  useEffect(() => {
    const id = setInterval(() => setNow(clock.now()), 20_000);
    return () => clearInterval(id);
  }, []);

  useEffect(() => {
    let live = true;
    (async () => {
      const [plan, checkIns, snap] = await Promise.all([repository.getRoutinePlan(), repository.getRecentCheckIns(60), loadSkinSnapshot().catch(() => null)]);
      if (live) setData({ plan, checkIns, snap });
    })();
    return () => { live = false; };
  }, [doneLog, sensorCount, visionCount, pathname]);

  const day = localDay(now);
  const todayLog = log.day === day ? log : emptyDay(day);
  const nowMin = minutesOf(now);

  const schedule = useMemo(() => {
    if (!data?.plan) return EMPTY;
    const l = log.day === day ? log : emptyDay(day);
    return buildSchedule({
      plan: data.plan, prefs, weather, premium, day, nowMin, custom, moved: l.moved, doneTaskIds: l.doneTasks,
      doneStepIds: doneLog[day] ?? data.checkIns.find((c) => localDay(c.date) === day)?.completedStepIds ?? [],
      holdActives: (data.snap?.result.routineChange ?? "none") !== "none",
    });
  }, [data, prefs, weather, premium, day, nowMin, custom, log, doneLog]);

  const complete = useCallback(async (t: AgentTask, done = true) => {
    if (t.stepIds.length) return setStepsDone(t.stepIds, done);
    useAgentStore.getState().updateDay(day, (d) => ({ doneTasks: done ? [...new Set([...d.doneTasks, t.id])] : d.doneTasks.filter((x) => x !== t.id) }));
  }, [day]);

  const snooze = useCallback((t: AgentTask, minutes = 15) => {
    useAgentStore.getState().updateDay(day, (d) => ({ moved: { ...d.moved, [t.id]: Math.min(1439, nowMin + minutes) } }));
  }, [day, nowMin]);

  return { ...schedule, loaded: !!data, plan: data?.plan ?? null, checkIns: data?.checkIns ?? [], snap: data?.snap ?? null, day, nowMin, now, todayLog, weather, premium, prefs, custom, complete, snooze };
}
export type Agent = ReturnType<typeof useAgent>;
