"use client";

import { useEffect, useState } from "react";
import { usePathname } from "next/navigation";
import { Bell, Check, Clock, X } from "lucide-react";
import { fetchWeather } from "@/adapters/weather";
import { toAnnounce } from "@/core/agent/schedule";
import { bnTime } from "@/core/agent/time";
import { useAgent } from "@/hooks/useAgent";
import { notify } from "@/lib/notify";
import { useAgentStore } from "@/store/agent-store";
import { useAppStore } from "@/store/app-store";
import { useDemoStore } from "@/store/demo-store";
import { useWeatherStore } from "@/store/weather-store";

/** Runs on every app page: keeps the forecast fresh and announces due tasks (in-app card + system notification). */
export function AgentRunner() {
  const agent = useAgent();
  const pathname = usePathname();
  const city = useAppStore((s) => s.profile?.cityId ?? s.selectedCityId);
  const forceOffline = useDemoStore((s) => s.isForceOffline);
  const [shown, setShown] = useState<string | null>(null);

  useEffect(() => {
    let live = true;
    const load = () => fetchWeather(city, forceOffline).then((w) => live && useWeatherStore.getState().setWeather(w));
    void load();
    const id = setInterval(load, 30 * 60_000);
    return () => { live = false; clearInterval(id); };
  }, [city, forceOffline]);

  const { tasks, day, todayLog } = agent;
  useEffect(() => {
    const due = toAnnounce(tasks, todayLog.notified);
    if (!due.length) return;
    useAgentStore.getState().updateDay(day, (d) => ({ notified: [...d.notified, ...due.map((t) => `${t.id}@${t.at}`)] }));
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setShown(due[0].id);
    if (useAgentStore.getState().notifications) {
      const [title, body] = due.length === 1 ? [due[0].title, due[0].body] : [`এখন ${due.length.toLocaleString("bn-BD")}টি কাজ`, due.map((t) => t.title).join(", ")];
      void notify(title, body, `skinmap-${due[0].id}`);
    }
  }, [tasks, todayLog.notified, day]);

  const task = tasks.find((t) => t.id === shown && t.status === "due");
  if (!task || /\/(scan|onboarding|agent)$/.test(pathname)) return null;

  return (
    <div role="alert" className="absolute inset-x-3 top-12 z-50 rounded-2xl border border-teal-200 bg-white p-4 shadow-xl">
      <div className="flex items-start gap-3">
        <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-teal-50 text-teal-700"><Bell size={18} aria-hidden /></span>
        <div className="min-w-0 flex-1">
          <p className="text-[11px] text-navy-400">{bnTime(task.at)}</p>
          <p className="font-semibold text-navy-950">{task.title}</p>
          <p className="text-xs leading-relaxed text-slate-600">{task.body}</p>
        </div>
        <button onClick={() => setShown(null)} aria-label="বন্ধ করুন" className="-mr-2 -mt-2 flex items-center justify-center text-slate-400"><X size={18} /></button>
      </div>
      <div className="mt-2 flex gap-2">
        <button onClick={() => void agent.complete(task)} className="flex flex-1 items-center justify-center gap-1 rounded-xl bg-teal-600 text-sm font-semibold text-white"><Check size={16} aria-hidden /> করেছি</button>
        <button onClick={() => agent.snooze(task)} className="flex flex-1 items-center justify-center gap-1 rounded-xl bg-surface-100 text-sm font-medium text-slate-700"><Clock size={16} aria-hidden /> ১৫ মিনিট পর</button>
      </div>
    </div>
  );
}
