"use client";

import { useEffect } from "react";
import Link from "next/link";
import { Bot, Camera, Check, CheckCircle2, ChevronRight, Circle, Flame, Moon, Sun } from "lucide-react";
import { WeatherStrip } from "@/components/agent/WeatherStrip";
import { nextTask } from "@/core/agent/schedule";
import { bnTime } from "@/core/agent/time";
import { completionByDay, localDay, streak } from "@/core/routine/today";
import type { RoutineStep } from "@/db/schema";
import { useAgent } from "@/hooks/useAgent";
import { setStepsDone } from "@/lib/complete-steps";
import { formatBnDate } from "@/lib/format-bn";
import { cn } from "@/lib/utils";
import { useAppStore } from "@/store/app-store";
import { useRoutineLog } from "@/store/routine-log-store";

const greeting = (h: number) => (h < 5 ? "শুভ রাত্রি" : h < 12 ? "শুভ সকাল" : h < 16 ? "শুভ দুপুর" : h < 19 ? "শুভ বিকাল" : "শুভ সন্ধ্যা");

export default function HomePage() {
  const profile = useAppStore((s) => s.profile);
  const done = useRoutineLog((s) => s.done);
  const agent = useAgent();
  const { plan, checkIns, day, now, weather, nowMin, tasks } = agent;

  useEffect(() => {
    // eslint-disable-next-line @next/next/no-location-assign-relative-destination
    if (!profile) window.location.href = "/bn/onboarding";
  }, [profile]);

  if (!profile || !plan) {
    return (
      <div className="flex flex-col gap-4 p-6">
        <div className="h-8 w-1/2 animate-pulse rounded bg-surface-200" />
        <div className="h-32 animate-pulse rounded-2xl bg-surface-200" />
        <div className="h-48 animate-pulse rounded-2xl bg-surface-200" />
      </div>
    );
  }

  const total = plan.morningSteps.length + plan.eveningSteps.length;
  const byDay = completionByDay(checkIns.filter((c) => !(localDay(c.date) in done)), total, done);
  const days = streak(byDay, day);
  const doneToday = new Set(done[day] ?? checkIns.find((c) => localDay(c.date) === day)?.completedStepIds ?? []);
  const next = nextTask(tasks);

  return (
    <div className="space-y-5 p-6 pb-28">
      <header>
        <h1 className="mb-1 font-display text-2xl font-bold text-navy-950">{greeting(now.getHours())}!</h1>
        <p className="text-sm text-slate-500">{profile.displayName} · {formatBnDate(now)}</p>
      </header>

      <section className="rounded-3xl bg-linear-to-br from-teal-600 to-teal-800 p-5 text-white">
        <div className="flex items-center justify-between">
          <h2 className="flex items-center gap-2 text-sm font-semibold"><Bot size={18} aria-hidden /> স্কিন এজেন্ট</h2>
          <span className="inline-flex items-center gap-1 text-xs"><Flame size={14} aria-hidden /> {days ? `টানা ${days.toLocaleString("bn-BD")} দিন` : "আজ শুরু করুন"}</span>
        </div>
        {next ? (
          <div className="mt-3 flex items-end gap-3">
            <div className="min-w-0 flex-1">
              <p className="text-xs text-white/80">{next.status === "due" ? "এখনই" : bnTime(next.at)}</p>
              <p className="font-display text-xl font-bold">{next.title}</p>
              <p className="line-clamp-2 text-xs text-white/80">{next.body}</p>
            </div>
            {next.status === "due" && <button onClick={() => void agent.complete(next)} aria-label={`${next.title} করেছি`} className="flex items-center justify-center rounded-full bg-white text-teal-700"><Check aria-hidden /></button>}
          </div>
        ) : <p className="mt-3 font-display text-lg font-bold">আজকের সব কাজ শেষ 🎉</p>}
        <Link href="/bn/agent" className="mt-3 flex items-center justify-center gap-1 rounded-xl bg-white/15 text-sm font-medium">পুরো দিনের পরিকল্পনা <ChevronRight size={16} aria-hidden /></Link>
      </section>

      {weather && <WeatherStrip weather={weather} nowMin={nowMin} />}

      <Link href="/bn/scan" className="flex items-center gap-3 rounded-2xl border border-surface-200 bg-white p-4">
        <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-teal-50 text-teal-700"><Camera size={20} aria-hidden /></span>
        <span className="flex-1 text-sm"><b className="block text-navy-950">ত্বকের ছবি বিশ্লেষণ</b><span className="text-slate-600">ক্যামেরা বা গ্যালারি থেকে</span></span>
        <ChevronRight size={18} className="text-slate-400" aria-hidden />
      </Link>

      <Steps title="সকালের রুটিন" Icon={Sun} steps={plan.morningSteps} done={doneToday} />
      <Steps title="রাতের রুটিন" Icon={Moon} steps={plan.eveningSteps} done={doneToday} />

      <Link href="/bn/checkin" className="flex w-full items-center justify-center gap-2 rounded-2xl bg-navy-950 py-3 font-semibold text-white">
        <CheckCircle2 size={18} aria-hidden /> আজকের চেক-ইন দিন
      </Link>
    </div>
  );
}

function Steps({ title, Icon, steps, done }: { title: string; Icon: typeof Sun; steps: RoutineStep[]; done: Set<string> }) {
  return (
    <section>
      <h2 className="mb-3 flex items-center gap-2 font-semibold text-navy-950"><Icon size={18} className="text-amber-dark" aria-hidden /> {title}</h2>
      <div className="space-y-2">
        {steps.map((s) => {
          const ok = done.has(s.id);
          return (
            <button key={s.id} onClick={() => void setStepsDone([s.id], !ok)} aria-pressed={ok}
              className={cn("flex w-full items-start gap-3 rounded-2xl border p-4 text-left transition", ok ? "border-teal-100 bg-teal-50" : "border-surface-200 bg-white")}>
              {ok ? <CheckCircle2 size={20} className="mt-0.5 shrink-0 text-teal-600" aria-hidden /> : <Circle size={20} className="mt-0.5 shrink-0 text-slate-300" aria-hidden />}
              <span><span className="block font-medium text-navy-950">{s.nameBn}</span><span className="block text-sm text-slate-600">{s.whyBn}</span></span>
            </button>
          );
        })}
      </div>
    </section>
  );
}
