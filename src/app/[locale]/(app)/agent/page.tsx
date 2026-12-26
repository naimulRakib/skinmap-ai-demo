"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Bell, Bot, Crown, Loader2, RefreshCw, Send, Trash2 } from "lucide-react";
import { askCoach } from "@/adapters/llm/coach";
import { Timeline } from "@/components/agent/Timeline";
import { WeatherStrip } from "@/components/agent/WeatherStrip";
import type { AgentPrefs, CoachAction, CoachResponse } from "@/contracts";
import type { AgentTask } from "@/core/agent/schedule";
import { bnTime, toHHMM, toMin } from "@/core/agent/time";
import { useAgent } from "@/hooks/useAgent";
import { enableNotifications, notify, notifyState, subscribePush, unsubscribePush } from "@/lib/notify";
import { MAX_CUSTOM, useAgentStore } from "@/store/agent-store";
import { useSession } from "@/store/session-store";
import { useDemoStore } from "@/store/demo-store";

// store actions never change
const { setPrefs, applyActions, removeCustom, setNotifications, updateDay } = useAgentStore.getState();

const EXAMPLES = ["কাল সকাল ৬টায় উঠব", "দুপুর ১টায় সানস্ক্রিন মনে করিয়ে দাও", "আজ বাসায় থাকব"];

function describe(a: CoachAction, tasks: AgentTask[]): string {
  switch (a.type) {
    case "set_wake": return `ওঠার সময়: ${bnTime(toMin(a.time))}`;
    case "set_sleep": return `ঘুমের সময়: ${bnTime(toMin(a.time))}`;
    case "set_leave": return a.time ? `বের হওয়ার সময়: ${bnTime(toMin(a.time))}` : "বাসায় থাকবেন";
    case "set_outdoor": return a.outdoor ? "দিনে বাইরে থাকবেন" : "দিনে ভেতরে থাকবেন";
    case "add_reminder": return `নতুন রিমাইন্ডার: ${bnTime(toMin(a.time))}, ${a.text}`;
    case "move_task": return `${tasks.find((t) => t.id === a.taskId)?.title ?? "কাজ"}: ${bnTime(toMin(a.time))}`;
  }
}

interface Turn { q: string; res: CoachResponse; changes: string[] }

export default function AgentPage() {
  const agent = useAgent();
  const router = useRouter();
  const notifications = useAgentStore((s) => s.notifications);
  const forceOffline = useDemoStore((s) => s.isForceOffline);
  const me = useSession((s) => s.me);
  const [turn, setTurn] = useState<Turn | null>(null);
  const [input, setInput] = useState("");
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);
  const [linking, setLinking] = useState(false);
  const { premium, tasks, weather, snap, prefs, day, nowMin, loaded } = agent;

  const ask = useCallback((message: string | null) => askCoach({
    message, weather, prefs, now: toHHMM(nowMin),
    context: snap?.aiContext ?? { skin: null, decision: null, profile: null },
    tasks: tasks.slice(0, 40).map((t) => ({ id: t.id, time: toHHMM(t.at), title: t.title.slice(0, 120), status: t.status })),
  }, forceOffline), [weather, prefs, nowMin, snap, tasks, forceOffline]);

  const makePlan = useCallback(async () => {
    const res = await ask(null);
    useDemoStore.getState().setAiMode(res.source === "gemini" ? "live" : "template");
    updateDay(day, () => ({ plan: { text: res.text, source: res.source } }));
  }, [ask, day, updateDay]);

  // one plan per day, written the first time the agent is opened that day
  const planFor = useRef<string | null>(null);
  const hasPlan = !!agent.todayLog.plan;
  useEffect(() => {
    if (!premium || !loaded || !weather || hasPlan || planFor.current === day) return;
    planFor.current = day;
    void makePlan();
  }, [premium, loaded, weather, hasPlan, day, makePlan]);

  const send = async (text: string) => {
    const q = text.trim();
    if (!q || busy) return;
    setBusy(true);
    setInput("");
    const res = await ask(q);
    const changes = res.actions.map((a) => describe(a, tasks));
    applyActions(day, res.actions);
    useDemoStore.getState().setAiMode(res.source === "gemini" ? "live" : "template");
    setTurn({ q, res, changes });
    setBusy(false);
  };

  const toggleNotifications = async () => {
    if (notifications) { void unsubscribePush(); setNotice(null); return setNotifications(false); }
    const s = await enableNotifications();
    setNotifications(s === "granted");
    const own = s === "granted" && me?.user?.role === "user" && me.vapidKey;
    if (s === "granted") void notify("রিমাইন্ডার চালু হয়েছে", "সময় হলে এভাবেই মনে করিয়ে দেব।", "skinmap-test");
    let background = false;
    if (own) {
      setLinking(true);
      setNotice("অ্যাপ বন্ধ থাকলেও যাতে রিমাইন্ডার আসে, সেই সংযোগ তৈরি হচ্ছে…");
      const slow = setTimeout(() => setNotice("সংযোগে সময় লাগছে, চেষ্টা চলছে। ততক্ষণ অ্যাপ খোলা থাকলে রিমাইন্ডার আসবে।"), 15_000);
      background = await subscribePush(own);
      clearTimeout(slow);
      setLinking(false);
      if (!useAgentStore.getState().notifications) return; // switched off while waiting
    }
    setNotice(s === "granted" ? (background ? "চালু হয়েছে। অ্যাপ বন্ধ থাকলেও রিমাইন্ডার আসবে।" : own ? "এখানে শুধু অ্যাপ খোলা থাকলে রিমাইন্ডার আসবে। আইফোনে আগে অ্যাপটি হোম স্ক্রিনে যোগ করুন।" : "অ্যাপ খোলা থাকলে রিমাইন্ডার আসবে। বন্ধ থাকলেও পেতে অ্যাকাউন্টে প্রবেশ করুন।") : s === "denied" ? "ব্রাউজারের সেটিংসে নোটিফিকেশন বন্ধ করা আছে। সেখান থেকে চালু করুন।" : "এই ব্রাউজারে নোটিফিকেশন চলে না। অ্যাপের ভেতরের রিমাইন্ডার চলবে।");
  };

  const testPush = async () => {
    const r = await fetch("/api/push/test", { method: "POST" }).catch(() => null);
    setNotice(r?.ok ? "৮ সেকেন্ড পর আসবে। এর মধ্যে অ্যাপের ট্যাবটি বন্ধ করে দেখুন।" : r?.status === 409 ? "এই ব্রাউজারে অ্যাপ বন্ধ অবস্থার রিমাইন্ডার চালু হয়নি। নোটিফিকেশন বন্ধ করে আবার চালু করুন।" : r?.status === 429 ? "অনেকবার পাঠানো হয়েছে। দশ মিনিট পর আবার চেষ্টা করুন।" : "পাঠানো যায়নি। আবার চেষ্টা করুন।");
  };

  const onDone = (t: AgentTask, done: boolean) => {
    if (t.kind === "checkin" && done) router.push("/bn/checkin"); // submitting the form completes the task
    else void agent.complete(t, done);
  };
  const doneCount = tasks.filter((t) => t.status === "done").length;

  return (
    <div className="space-y-5 p-6 pb-28">
      <header>
        <h1 className="flex items-center gap-2 font-display text-2xl font-bold text-navy-950">
          <Bot className="text-teal-600" aria-hidden /> স্কিন এজেন্ট
        </h1>
        <p className="mt-1 text-sm text-slate-600">{premium ? "সময় ধরে আপনার সারাদিনের যত্ন সামলায়" : "ফ্রি: সকাল ও রাতের রিমাইন্ডার"}</p>
      </header>

      {weather && <WeatherStrip weather={weather} nowMin={nowMin} />}

      {premium ? (
        <section className="rounded-2xl border border-teal-200 bg-teal-50 p-4">
          <div className="flex items-center justify-between">
            <h2 className="text-sm font-semibold text-teal-900">আজকের পরিকল্পনা</h2>
            <button onClick={() => void makePlan()} aria-label="পরিকল্পনা নতুন করে লিখুন" className="-my-2 -mr-2 flex items-center justify-center text-teal-700"><RefreshCw size={16} /></button>
          </div>
          <p className="text-sm leading-relaxed text-teal-900">{agent.todayLog.plan?.text ?? "পরিকল্পনা তৈরি হচ্ছে…"}</p>
          {agent.todayLog.plan && <p className="mt-1 text-[11px] text-teal-700">{agent.todayLog.plan.source === "gemini" ? "Gemini লিখেছে" : "নিয়মভিত্তিক সারাংশ"}</p>}

          <div className="mt-3 border-t border-teal-200 pt-3" aria-live="polite">
            {turn && (
              <div className="mb-3 space-y-1 text-sm">
                <p className="text-xs text-teal-700">আপনি: {turn.q}</p>
                <p className="leading-relaxed text-navy-950">{turn.res.text}</p>
                {turn.changes.map((c) => <p key={c} className="text-xs font-medium text-teal-800">✓ {c}</p>)}
              </div>
            )}
            <form onSubmit={(e) => { e.preventDefault(); void send(input); }} className="flex gap-2">
              <input value={input} onChange={(e) => setInput(e.target.value)} maxLength={500} aria-label="এজেন্টকে বলুন" placeholder="এজেন্টকে বলুন…"
                className="min-w-0 flex-1 rounded-xl border border-teal-200 bg-white px-3 text-sm outline-none focus:ring-2 focus:ring-teal-500" />
              <button disabled={busy || !input.trim()} aria-label="পাঠান" className="flex items-center justify-center rounded-xl bg-teal-600 text-white disabled:opacity-50">{busy ? <Loader2 size={18} className="animate-spin" /> : <Send size={18} />}</button>
            </form>
            {!turn && <div className="mt-2 flex flex-wrap gap-2">{EXAMPLES.map((e) => <button key={e} onClick={() => void send(e)} disabled={busy} className="rounded-full bg-white px-3 text-xs text-teal-800">{e}</button>)}</div>}
          </div>
        </section>
      ) : (
        <Link href="/bn/premium" className="flex items-center gap-3 rounded-2xl bg-navy-950 p-4 text-white">
          <Crown className="shrink-0 text-amber" aria-hidden />
          <span className="text-sm leading-relaxed"><b className="block">প্রিমিয়াম এজেন্ট আনলক করুন</b>প্রতিটি ধাপের সময়, রোদ দেখে সানস্ক্রিন, আর বাংলায় কথা বলে সময় বদলান।</span>
        </Link>
      )}

      <section>
        <h2 className="mb-2 flex items-center justify-between text-sm font-semibold text-navy-950">
          আজকের সময়সূচি <span className="font-normal text-slate-500">{doneCount.toLocaleString("bn-BD")}/{tasks.length.toLocaleString("bn-BD")} সম্পন্ন</span>
        </h2>
        {agent.held.length > 0 && (
          <div className="mb-2 rounded-2xl bg-amber-light p-3 text-xs leading-relaxed text-amber-900">
            {agent.held.map((h) => <p key={h.step.id}><b>{h.step.nameBn}</b>: {h.reason}</p>)}
          </div>
        )}
        <Timeline tasks={tasks} onDone={onDone} onSnooze={(t) => agent.snooze(t)} />
        {loaded && !tasks.length && <p className="py-6 text-center text-sm text-slate-500">কোনো রুটিন পাওয়া যায়নি।</p>}
      </section>

      <section className="rounded-2xl border border-surface-200 bg-white p-4">
        <h2 className="mb-2 text-sm font-semibold text-navy-950">আপনার দিন</h2>
        <TimeRow label="ঘুম থেকে উঠি" value={prefs.wake} onChange={(wake) => setPrefs({ wake })} />
        <Toggle label="বাসা থেকে বের হই" on={prefs.leave !== null} onChange={(on) => setPrefs({ leave: on ? "09:00" : null })} />
        {prefs.leave !== null && <TimeRow label="বের হওয়ার সময়" value={prefs.leave} onChange={(leave) => setPrefs({ leave })} />}
        <TimeRow label="ঘুমাতে যাই" value={prefs.sleep} onChange={(sleep) => setPrefs({ sleep })} />
        <Toggle label="দিনে বাইরে রোদে থাকি" on={prefs.outdoor} onChange={(outdoor) => setPrefs({ outdoor })} />
        <Toggle label="ফোন বা কম্পিউটারে নোটিফিকেশন" on={notifications && notifyState() !== "denied"} onChange={() => void toggleNotifications()} />
        {notifications && me?.user?.role === "user" && <button id="push-test" disabled={linking} onClick={() => void testPush()} className="my-2 w-full rounded-xl bg-surface-100 text-sm font-medium text-navy-950 disabled:opacity-50">টেস্ট রিমাইন্ডার পাঠান</button>}
        {notice && <p role="status" className="text-xs text-slate-700">{notice}</p>}
        <p className="mt-1 flex gap-1 text-[11px] leading-relaxed text-slate-500"><Bell size={12} className="mt-0.5 shrink-0" aria-hidden /> {me?.user?.role === "user" ? "নোটিফিকেশন চালু থাকলে অ্যাপ বন্ধ থাকলেও রিমাইন্ডার আসবে।" : "অ্যাপ বা ব্রাউজার ট্যাব খোলা থাকলে রিমাইন্ডার আসবে। বন্ধ থাকলেও পেতে অ্যাকাউন্টে প্রবেশ করুন।"}</p>
      </section>

      {premium && agent.custom.length > 0 && (
        <section className="rounded-2xl border border-surface-200 bg-white p-4">
          <h2 className="mb-1 text-sm font-semibold text-navy-950">নিজের রিমাইন্ডার <span className="font-normal text-slate-500">(সর্বোচ্চ {MAX_CUSTOM.toLocaleString("bn-BD")}টি)</span></h2>
          {agent.custom.map((c) => (
            <div key={c.id} className="flex items-center justify-between text-sm text-slate-700">
              <span>{bnTime(toMin(c.time))}: {c.text}</span>
              <button onClick={() => removeCustom(c.id)} aria-label={`${c.text} মুছুন`} className="flex items-center justify-center text-slate-400"><Trash2 size={16} /></button>
            </div>
          ))}
        </section>
      )}
      <p className="text-center text-xs text-slate-500">এটি সাধারণ যত্নের পরামর্শ, চিকিৎসা নয়।</p>
    </div>
  );
}

function TimeRow({ label, value, onChange }: { label: string; value: string; onChange: (v: NonNullable<AgentPrefs["leave"]>) => void }) {
  return (
    <label className="flex min-h-12 items-center justify-between text-sm text-slate-700">
      {label}
      <input type="time" value={value} onChange={(e) => e.target.value && onChange(e.target.value)} className="rounded-lg border border-surface-200 bg-white px-2 py-1.5 text-navy-950" />
    </label>
  );
}

function Toggle({ label, on, onChange }: { label: string; on: boolean; onChange: (on: boolean) => void }) {
  return (
    <button role="switch" aria-checked={on} onClick={() => onChange(!on)} className="flex w-full items-center justify-between text-left text-sm text-slate-700">
      {label}
      <span className={`flex h-6 w-11 items-center rounded-full p-0.5 transition ${on ? "justify-end bg-teal-600" : "bg-slate-300"}`}><span className="h-5 w-5 rounded-full bg-white" /></span>
    </button>
  );
}
