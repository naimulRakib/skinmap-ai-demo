"use client";

import { Bell, Check, CloudSun, ClipboardCheck, Clock, Droplets, Sun, Thermometer, type LucideIcon } from "lucide-react";
import type { AgentTask, TaskKind } from "@/core/agent/schedule";
import { bnTime } from "@/core/agent/time";
import { cn } from "@/lib/utils";

const ICON: Record<TaskKind, LucideIcon> = { routine: Droplets, step: Droplets, sunscreen: Sun, sun: CloudSun, heat: Thermometer, checkin: ClipboardCheck, custom: Bell };

export function Timeline({ tasks, onDone, onSnooze }: { tasks: AgentTask[]; onDone: (t: AgentTask, done: boolean) => void; onSnooze: (t: AgentTask) => void }) {
  return (
    <ol className="space-y-2">
      {tasks.map((t) => {
        const Icon = ICON[t.kind];
        const done = t.status === "done", due = t.status === "due";
        return (
          <li key={t.id} data-task={t.id} data-status={t.status} className={cn("flex items-start gap-3 rounded-2xl border bg-white p-3", due ? "border-teal-500 ring-1 ring-teal-500" : "border-surface-200", done && "opacity-70")}>
            <span className={cn("mt-1 flex h-8 w-8 shrink-0 items-center justify-center rounded-lg", t.kind === "sunscreen" || t.kind === "sun" ? "bg-amber-light text-amber-dark" : "bg-teal-50 text-teal-700")}><Icon size={16} aria-hidden /></span>
            <div className="min-w-0 flex-1">
              <p className="text-xs text-slate-500">
                {bnTime(t.at)}
                {due && <b className="ml-2 text-teal-700">এখন</b>}
                {t.status === "missed" && <span className="ml-2 text-coral-dark">বাদ পড়েছে</span>}
              </p>
              <p className={cn("text-sm font-semibold text-navy-950", done && "line-through decoration-teal-500")}>{t.title}</p>
              {!done && <p className="text-xs leading-relaxed text-slate-600">{t.body}</p>}
              {due && <button onClick={() => onSnooze(t)} className="inline-flex items-center gap-1 text-xs font-medium text-slate-600"><Clock size={12} aria-hidden /> ১৫ মিনিট পর মনে করান</button>}
            </div>
            <button onClick={() => onDone(t, !done)} aria-pressed={done} aria-label={`${t.title}: ${done ? "সম্পন্ন" : "সম্পন্ন করুন"}`} className="flex items-center justify-center">
              <span className={cn("flex h-7 w-7 items-center justify-center rounded-full border-2", done ? "border-teal-600 bg-teal-600 text-white" : "border-slate-300")}>{done && <Check size={14} strokeWidth={3} />}</span>
            </button>
          </li>
        );
      })}
    </ol>
  );
}
