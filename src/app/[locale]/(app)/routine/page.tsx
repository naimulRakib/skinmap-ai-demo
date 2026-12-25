"use client";

import { useEffect, useMemo, useState } from "react";
import { Sun, Moon, Flame, Droplets, ShieldCheck, Sparkles, FlaskConical, ChevronDown, Check, Stethoscope, Lock, Info, Clock, Ban, Lightbulb } from "lucide-react";
import { repository } from "@/adapters/store/repository";
import { clock } from "@/adapters/clock/demo";
import { loadSkinSnapshot } from "@/lib/skin-snapshot";
import { getBlock, type RoutineCategory } from "@/core/routine/builder";
import { DOCTOR_STEP_PREFIX } from "@/core/routine/doctor";
import { completionByDay, defaultPeriod, heatmap, localDay, streak, addDays } from "@/core/routine/today";
import { personalReasons, todayHeadline } from "@/core/routine/personalize";
import { DECISION_THRESHOLDS } from "@/lib/constants";
import { useAppStore } from "@/store/app-store";
import { useRoutineLog } from "@/store/routine-log-store";
import type { CheckIn, RoutinePlan, RoutineStep } from "@/db/schema";
import type { SkinState } from "@/contracts";
import { cn } from "@/lib/utils";

const bn = (n: number) => n.toLocaleString("bn-BD");
const WEEKDAY = ["রবি", "সোম", "মঙ্গল", "বুধ", "বৃহ", "শুক্র", "শনি"];

const CAT: Record<RoutineCategory, { Icon: typeof Sun; cls: string }> = {
  cleanse: { Icon: Droplets, cls: "bg-sky-100 text-sky-700" },
  treat: { Icon: FlaskConical, cls: "bg-violet-100 text-violet-700" },
  hydrate: { Icon: Sparkles, cls: "bg-teal-100 text-teal-700" },
  protect: { Icon: ShieldCheck, cls: "bg-amber-100 text-amber-700" },
};

function Ring({ pct }: { pct: number }) {
  const r = 26, c = 2 * Math.PI * r;
  return (
    <svg width="64" height="64" viewBox="0 0 64 64" role="img" aria-label={`আজ ${bn(Math.round(pct * 100))}% সম্পন্ন`}>
      <circle cx="32" cy="32" r={r} fill="none" stroke="#e7e7e7" strokeWidth="6" />
      <circle cx="32" cy="32" r={r} fill="none" stroke="#0d9488" strokeWidth="6" strokeLinecap="round"
        strokeDasharray={`${c * pct} ${c}`} transform="rotate(-90 32 32)" style={{ transition: "stroke-dasharray .4s" }} />
      <text x="32" y="37" textAnchor="middle" fontSize="14" fontWeight="700" fill="#191919">{bn(Math.round(pct * 100))}%</text>
    </svg>
  );
}

interface Reviewed { ids: string[]; demo: boolean }

function StepCard({ step, index, last, done, onToggle, skin, reviewed }: {
  step: RoutineStep; index: number; last: boolean; done: boolean; onToggle: () => void; skin: SkinState | null;
  /** product ids approved by dermatologists; null = not known (offline) */
  reviewed: Reviewed | null;
}) {
  const [open, setOpen] = useState(false);
  const b = getBlock(step.blockId);
  const cat = CAT[b?.category ?? "treat"];
  const personal = b ? personalReasons(b.category, b.id, skin) : [];
  const byDoctor = step.id.startsWith(DOCTOR_STEP_PREFIX);

  return (
    <li className="relative flex gap-3">
      <div className="flex flex-col items-center">
        <button onClick={onToggle} aria-pressed={done} aria-label={`${step.nameBn} ${done ? "সম্পন্ন" : "বাকি"}`}
          className={cn("z-10 flex h-9 w-9 shrink-0 items-center justify-center rounded-full border-2 text-sm font-bold transition",
            done ? "border-teal-600 bg-teal-600 text-white" : "border-surface-300 bg-white text-navy-500")}>
          {done ? <Check size={18} aria-hidden /> : bn(index + 1)}
        </button>
        {!last && <div className={cn("w-0.5 flex-1", done ? "bg-teal-300" : "bg-surface-200")} />}
      </div>

      <div className={cn("mb-4 flex-1 rounded-2xl border bg-white p-4 shadow-sm transition", done ? "border-teal-200 opacity-80" : "border-surface-200", byDoctor && "ring-2 ring-teal-400")}>
        <div className="flex items-start gap-3">
          <span className={cn("flex h-9 w-9 shrink-0 items-center justify-center rounded-xl", cat.cls)}><cat.Icon size={18} aria-hidden /></span>
          <div className="min-w-0 flex-1">
            <div className="flex flex-wrap items-center gap-1.5">
              <h3 className={cn("font-semibold text-navy-900", done && "line-through decoration-teal-500")}>{step.nameBn}</h3>
              {b && <span className="rounded-full bg-surface-100 px-2 py-0.5 text-[10px] text-slate-600">{b.categoryBn}</span>}
              {b && reviewed && <span className={cn("rounded-full px-2 py-0.5 text-[10px]", reviewed.ids.includes(b.id) ? "bg-teal-50 text-teal-800" : "bg-amber-50 text-amber-900")}>{reviewed.ids.includes(b.id) ? (reviewed.demo ? "ডেমো যাচাই" : "বিশেষজ্ঞ যাচাই করেছেন") : "খসড়া, যাচাই বাকি"}</span>}
              {byDoctor && <span className="inline-flex items-center gap-1 rounded-full bg-teal-600 px-2 py-0.5 text-[10px] font-semibold text-white"><Stethoscope size={10} aria-hidden /> ডাক্তারের পরামর্শে</span>}
            </div>
            <p className="mt-1 text-sm leading-relaxed text-navy-500">{b?.whyBn ?? step.whyBn}</p>
          </div>
        </div>

        {personal.length > 0 && (
          <div className="mt-3 rounded-xl bg-teal-50 p-2.5">
            <p className="mb-1 text-[11px] font-semibold text-teal-800">আপনার জন্য কেন আজ</p>
            {personal.map((p) => <p key={p} className="text-xs leading-relaxed text-teal-900">{p}</p>)}
          </div>
        )}

        {b && (
          <>
            <button onClick={() => setOpen((o) => !o)} aria-expanded={open} className="mt-3 flex w-full items-center justify-between text-xs font-medium text-navy-600">
              কীভাবে ব্যবহার করবেন <ChevronDown size={16} className={cn("transition", open && "rotate-180")} aria-hidden />
            </button>
            {open && (
              <div className="mt-2 space-y-3 text-sm">
                <ol className="list-decimal space-y-1 pl-5 text-navy-700">{b.howBn.map((h) => <li key={h}>{h}</li>)}</ol>
                <dl className="grid grid-cols-2 gap-2 text-xs">
                  <div className="rounded-lg bg-surface-50 p-2"><dt className="text-navy-400">পরিমাণ</dt><dd className="text-navy-800">{b.amountBn}</dd></div>
                  <div className="rounded-lg bg-surface-50 p-2"><dt className="flex items-center gap-1 text-navy-400"><Clock size={11} aria-hidden /> অপেক্ষা</dt><dd className="text-navy-800">{b.waitBn}</dd></div>
                  <div className="col-span-2 rounded-lg bg-surface-50 p-2"><dt className="text-navy-400">কতবার</dt><dd className="text-navy-800">{b.frequencyBn}</dd></div>
                </dl>
                <p className="flex gap-2 rounded-lg bg-amber-50 p-2 text-xs text-amber-900"><Lightbulb size={14} className="shrink-0" aria-hidden /> {b.tipBn}</p>
                {b.avoidWithBn && <p className="flex gap-2 rounded-lg bg-red-50 p-2 text-xs text-red-800"><Ban size={14} className="shrink-0" aria-hidden /> একসাথে নয়: {b.avoidWithBn}</p>}
              </div>
            )}
          </>
        )}
      </div>
    </li>
  );
}

export default function RoutinePage() {
  const profile = useAppStore((s) => s.profile);
  const done = useRoutineLog((s) => s.done);
  const setDay = useRoutineLog((s) => s.setDay);
  const [routine, setRoutine] = useState<RoutinePlan | null>(null);
  const [checkIns, setCheckIns] = useState<CheckIn[]>([]);
  const [skin, setSkin] = useState<SkinState | null>(null);
  const [reviewed, setReviewed] = useState<Reviewed | null>(null);
  useEffect(() => {
    fetch("/api/content/status").then((r) => (r.ok ? r.json() : null)).then((d) => d && setReviewed({ ids: d.reviewedBlocks, demo: d.demo }), () => undefined);
  }, []);
  const [period, setPeriod] = useState<"morning" | "evening">(() => defaultPeriod(clock.now()));
  const [today] = useState(() => localDay(clock.today()));

  useEffect(() => {
    let alive = true;
    (async () => {
      const [plan, cis, snap] = await Promise.all([repository.getRoutinePlan(), repository.getRecentCheckIns(60), loadSkinSnapshot().catch(() => null)]);
      if (!alive) return;
      setRoutine(plan);
      setCheckIns(cis);
      setSkin(snap?.skin ?? null);
    })();
    return () => { alive = false; };
  }, []);

  const total = routine ? routine.morningSteps.length + routine.eveningSteps.length : 0;
  // the routine log is authoritative for the days it holds (it records un-ticks too)
  const byDay = useMemo(() => completionByDay(checkIns.filter((c) => !(localDay(c.date) in done)), total, done), [checkIns, total, done]);
  const todayIds = useMemo(() => {
    return new Set(done[today] ?? checkIns.find((c) => localDay(c.date) === today)?.completedStepIds ?? []);
  }, [checkIns, done, today]);

  if (!routine) {
    return <div className="flex min-h-[50vh] items-center justify-center p-6"><div className="h-8 w-8 animate-pulse rounded-full bg-surface-200" /></div>;
  }

  const steps = period === "morning" ? routine.morningSteps : routine.eveningSteps;
  const pct = byDay[today] ?? 0;
  const strk = streak(byDay, today);
  const cells = heatmap(byDay, today, 28);
  const week = cells.slice(-7);
  const changedDay = localDay(routine.changedAt);
  let daysSinceChange = 0;
  for (let d = changedDay; d < today && daysSinceChange < 999; d = addDays(d, 1)) daysSinceChange++;
  const freezeLeft = DECISION_THRESHOLDS.ROUTINE_FREEZE_DAYS - daysSinceChange;
  const headline = todayHeadline(skin);
  const env = skin?.environment;
  const doneInPeriod = steps.filter((s) => todayIds.has(s.id)).length;

  const onToggle = async (stepId: string) => {
    const ids = todayIds.has(stepId) ? [...todayIds].filter((x) => x !== stepId) : [...todayIds, stepId];
    setDay(today, ids);
    if (!profile) return;
    const prev = checkIns.find((c) => localDay(c.date) === today);
    const checkIn: CheckIn = {
      id: prev?.id ?? `checkin-routine-${today}`, profileId: profile.id, date: clock.today(), completedStepIds: ids,
      irritationLevel: prev?.irritationLevel ?? 0, redFlags: prev?.redFlags ?? [], note: prev?.note ?? null,
      source: "user-reported", isSynthetic: false,
    };
    await repository.saveCheckIn(checkIn);
    setCheckIns((list) => [checkIn, ...list.filter((c) => localDay(c.date) !== today)]);
  };

  return (
    <div className="p-6 pb-28">
      <header className="mb-5 mt-6 flex items-center justify-between gap-3">
        <div>
          <p className="text-xs text-navy-400">{clock.now().toLocaleDateString("bn-BD", { weekday: "long", day: "numeric", month: "long" })}</p>
          <h1 className="font-display text-2xl font-bold text-navy-900">আজকের রুটিন</h1>
          <p className="mt-1 inline-flex items-center gap-1 text-sm text-navy-600">
            <Flame size={16} className={strk ? "text-orange-500" : "text-navy-300"} aria-hidden />
            {strk ? `টানা ${bn(strk)} দিন` : "আজ থেকে শুরু করুন"}
          </p>
        </div>
        <Ring pct={pct} />
      </header>

      {(headline || env) && (
        <div className="mb-5 rounded-2xl bg-navy-900 p-4 text-white">
          {env && (
            <div className="mb-2 flex flex-wrap gap-2 text-xs">
              <span className="rounded-full bg-white/10 px-2.5 py-1">🌡 {bn(Math.round(env.tempC))}°C</span>
              <span className="rounded-full bg-white/10 px-2.5 py-1">💧 আর্দ্রতা {bn(Math.round(env.humidityPct))}%</span>
              {env.uvIndex !== undefined && <span className="rounded-full bg-white/10 px-2.5 py-1">☀ UV {bn(Math.round(env.uvIndex))}</span>}
            </div>
          )}
          {headline && <p className="text-sm leading-relaxed">{headline}</p>}
          <p className="mt-1 text-[11px] text-white/60">সেন্সর, স্ক্যান ও আবহাওয়ার তথ্য থেকে</p>
        </div>
      )}

      <div className="mb-5 flex rounded-2xl bg-surface-100 p-1">
        {(["morning", "evening"] as const).map((p) => {
          const list = p === "morning" ? routine.morningSteps : routine.eveningSteps;
          const n = list.filter((s) => todayIds.has(s.id)).length;
          return (
            <button key={p} onClick={() => setPeriod(p)}
              className={cn("flex flex-1 items-center justify-center gap-2 rounded-xl py-3 text-sm font-medium transition",
                period === p ? (p === "morning" ? "bg-white text-amber-600 shadow-sm" : "bg-white text-soft-blue-600 shadow-sm") : "text-navy-400")}>
              {p === "morning" ? <Sun size={18} aria-hidden /> : <Moon size={18} aria-hidden />}
              {p === "morning" ? "সকাল" : "রাত"} <span className="text-xs opacity-70">{bn(n)}/{bn(list.length)}</span>
            </button>
          );
        })}
      </div>

      <ol aria-label={period === "morning" ? "সকালের ধাপ" : "রাতের ধাপ"}>
        {steps.map((s, i) => (
          <StepCard key={s.id} step={s} index={i} last={i === steps.length - 1} done={todayIds.has(s.id)} onToggle={() => onToggle(s.id)} skin={skin} reviewed={reviewed} />
        ))}
      </ol>
      {steps.length === 0 && <p className="py-10 text-center text-sm text-navy-400">এই বেলার জন্য কোনো ধাপ নেই।</p>}
      {steps.length > 0 && doneInPeriod === steps.length && (
        <p className="mb-4 rounded-2xl bg-teal-50 p-3 text-center text-sm font-medium text-teal-800">চমৎকার! {period === "morning" ? "সকালের" : "রাতের"} রুটিন শেষ 🎉</p>
      )}

      {freezeLeft > 0 && (
        <div className="mb-5 flex gap-3 rounded-2xl border border-surface-200 bg-white p-4">
          <Lock size={18} className="mt-0.5 shrink-0 text-navy-400" aria-hidden />
          <p className="text-xs leading-relaxed text-navy-600">
            <span className="font-semibold text-navy-800">রুটিন {bn(DECISION_THRESHOLDS.ROUTINE_FREEZE_DAYS)} দিন অপরিবর্তিত থাকবে</span> (আরও {bn(freezeLeft)} দিন)।
            ফল বুঝতে ত্বকের সময় লাগে, তাই ঘন ঘন পণ্য বদলাবেন না। ডাক্তার চাইলে আগেই বদলাতে পারেন।
          </p>
        </div>
      )}

      <section className="mb-5 rounded-2xl border border-surface-200 bg-white p-4">
        <h2 className="mb-3 text-sm font-semibold text-navy-900">এই সপ্তাহ</h2>
        <div className="grid grid-cols-7 gap-1.5">
          {week.map((c) => {
            const [y, m, d] = c.date.split("-").map(Number);
            const v = c.value ?? 0;
            return (
              <div key={c.date} className="flex flex-col items-center gap-1">
                <span className={cn("text-[10px]", c.isToday ? "font-bold text-teal-700" : "text-navy-400")}>{WEEKDAY[new Date(y, m - 1, d).getDay()]}</span>
                <div className="relative flex h-16 w-full items-end overflow-hidden rounded-lg bg-surface-100" title={`${bn(Math.round(v * 100))}%`}>
                  <div className="w-full rounded-lg bg-teal-500 transition-all" style={{ height: `${Math.max(v ? 8 : 0, v * 100)}%` }} />
                </div>
                <span className="text-[10px] tabular-nums text-navy-500">{c.value === null ? "–" : `${bn(Math.round(v * 100))}%`}</span>
              </div>
            );
          })}
        </div>
      </section>

      <section className="mb-5 rounded-2xl border border-surface-200 bg-white p-4">
        <h2 className="mb-3 text-sm font-semibold text-navy-900">গত ৪ সপ্তাহ</h2>
        <div className="grid grid-cols-7 gap-1.5" role="img" aria-label="গত ২৮ দিনের রুটিন সম্পন্নের হার">
          {cells.map((c) => (
            <div key={c.date} title={`${c.date}: ${c.value === null ? "তথ্য নেই" : `${Math.round(c.value * 100)}%`}`}
              className={cn("aspect-square rounded-md", c.isToday && "ring-2 ring-navy-900 ring-offset-1")}
              style={{ background: c.value === null ? "#f1f1f1" : `rgba(13,148,136,${0.15 + 0.85 * c.value})` }} />
          ))}
        </div>
        <div className="mt-2 flex items-center justify-end gap-1 text-[10px] text-navy-400">
          কম {[0, 0.33, 0.66, 1].map((v) => <span key={v} className="h-3 w-3 rounded-sm" style={{ background: `rgba(13,148,136,${0.15 + 0.85 * v})` }} />)} বেশি
        </div>
      </section>

      <p className="flex items-center justify-center gap-1 text-center text-xs text-navy-300"><Info size={12} aria-hidden /> ডেমো প্রোটোটাইপ। কনটেন্ট বিশেষজ্ঞ পর্যালোচনার অপেক্ষায়।</p>
    </div>
  );
}
