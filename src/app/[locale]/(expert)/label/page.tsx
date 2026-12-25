"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { Download, Sparkles, Trash2, Undo2 } from "lucide-react";
import { StaffGate } from "@/components/account/StaffGate";
import { CLASS_INFO, LesionCanvas } from "@/components/labeling/LesionCanvas";
import { DIVISION_BN } from "@/content/bn/divisions";
import { LESION_CLASSES, type LabelInput, type LabelingStats, type Lesion, type LesionClass, type SampleStatus, type SampleView } from "@/contracts";
import { matchLesions } from "@/core/labeling/agreement";
import { readiness, type Gap } from "@/core/labeling/readiness";
import demoTraining from "@/content/demo-training.json";
import { cn } from "@/lib/utils";

const bn = (n: number) => n.toLocaleString("bn-BD");
const STATUS: Record<SampleStatus, string> = { needs_first: "নতুন", needs_second: "২য় মত দরকার", disputed: "মতভেদ, ৩য় মত দরকার", ready: "প্রস্তুত", rejected: "বাতিল" };
const SEVERITY = ["পরিষ্কার", "হালকা", "মাঝারি", "তীব্র"];
const TONE = ["#f4d9c0", "#e8c19a", "#cf9b6c", "#a8734a", "#7a4c2e", "#4a2e1e"];

interface Data { expert: string; samples: SampleView[]; stats: LabelingStats }

export default function LabelPage() {
  return <StaffGate roles={["expert", "admin"]} role="expert"><Labelling /></StaffGate>;
}

function Labelling() {
  const [data, setData] = useState<Data | null>(null);
  const [auth, setAuth] = useState<"loading" | "out" | "in" | "error">("loading");
  const [current, setCurrent] = useState<string | null>(null);

  const load = useCallback(async () => {
    try {
      const res = await fetch("/api/labeling/samples");
      if (res.status === 401) return setAuth("out");
      const d = (await res.json()) as Data;
      setData(d);
      setAuth("in");
      return d;
    } catch {
      setAuth("error");
    }
  }, []);
  // eslint-disable-next-line react-hooks/set-state-in-effect
  useEffect(() => { void load(); }, [load]);

  if (auth === "loading") return <p className="py-20 text-center text-slate-500">লোড হচ্ছে…</p>;
  if (auth === "error") return <p className="py-20 text-center text-coral-dark">সার্ভারে সমস্যা হয়েছে। পাতাটি আবার লোড করুন।</p>;
  if (auth === "out" || !data) return <p className="py-20 text-center text-coral-dark">আপনার প্রবেশের সময় শেষ। পাতাটি আবার লোড করুন।</p>;

  // disputed first, then second opinions, then new; finished ones are not offered
  const rank: Record<SampleStatus, number> = { disputed: 0, needs_second: 1, needs_first: 2, ready: 3, rejected: 3 };
  const open = data.samples.filter((s) => !s.myLabel && rank[s.status] < 3).sort((a, b) => Number(a.synthetic) - Number(b.synthetic) || rank[a.status] - rank[b.status]);
  const sample = data.samples.find((s) => s.id === current) ?? open[0] ?? data.samples[0];

  return (
    <div className="grid gap-6 lg:grid-cols-[230px_1fr]">
      <aside className="space-y-4">
        <Stats stats={data.stats} />
        <section>
          <h2 className="mb-2 text-sm font-semibold">তালিকা <span className="font-normal text-slate-500">({bn(open.length)}টি বাকি)</span></h2>
          <ul className="max-h-[50vh] space-y-1 overflow-y-auto">
            {data.samples.map((s) => (
              <li key={s.id}>
                <button onClick={() => setCurrent(s.id)} aria-current={s.id === sample?.id} className={cn("w-full rounded-xl px-3 py-1 text-left text-xs", s.id === sample?.id ? "bg-navy-950 text-white" : "bg-white")}>
                  <b>{s.synthetic ? `আঁকা নমুনা ${bn(Number(s.id.split("-")[1]))}${s.id.startsWith("synth") ? "" : "ক"}` : s.id}</b>{s.myLabel && " ✓"}
                  <span className="block opacity-70">{STATUS[s.status]}</span>
                </button>
              </li>
            ))}
          </ul>
        </section>
      </aside>
      {sample && <Editor key={sample.id} sample={sample} onSaved={async () => { setCurrent(null); await load(); }} />}
    </div>
  );
}

function Stats({ stats }: { stats: LabelingStats }) {
  const [msg, setMsg] = useState<string | null>(null);
  const runExport = async () => {
    const res = await fetch("/api/labeling/export", { method: "POST" }).catch(() => null);
    if (!res?.ok) return setMsg("এক্সপোর্ট হয়নি।");
    const r = (await res.json()) as { images: number; train: number; val: number; test: number };
    setMsg(r.images ? `${bn(r.images)}টি ছবি: ট্রেন ${bn(r.train)}, যাচাই ${bn(r.val)}, পরীক্ষা ${bn(r.test)}। এরপর ml/README.md দেখুন।` : "এখনো কোনো প্রস্তুত আসল ছবি নেই। আঁকা নমুনা ট্রেনিংয়ে যায় না।");
  };
  return (
    <section className="rounded-2xl border border-surface-200 bg-white p-4 text-sm">
      <h2 className="font-semibold">ডেটাসেট</h2>
      {stats.synthetic && <p className="mt-1 rounded-lg bg-amber-light px-2 py-1 text-xs text-amber-900">ডেমো: কম্পিউটারে আঁকা মুখ, কোনো মানুষের ছবি নয়।</p>}
      <p className="mt-1 text-slate-600">{stats.synthetic ? "আঁকা মুখ" : "আসল ছবি"} {bn(stats.total)}টি{!stats.synthetic && `, ${bn(stats.contributors)} জনের`}<br />প্রস্তুত {bn(stats.byStatus.ready)}টি, মতভেদ {bn(stats.byStatus.disputed)}টি</p>
      <p className="mt-3 text-xs text-slate-500">ত্বকের রঙ অনুযায়ী প্রস্তুত (ফিটজপ্যাট্রিক ১-৬)</p>
      <div className="mt-1 grid grid-cols-6 gap-1 text-center text-xs">
        {stats.byFitzpatrick.map((n, i) => <div key={i}><span className="block h-4 rounded" style={{ background: TONE[i] }} />{bn(n)}</div>)}
      </div>
      <Goals stats={stats} />
      <button onClick={() => void runExport()} className="mt-3 flex w-full items-center justify-center gap-2 rounded-xl bg-surface-100 text-sm font-medium"><Download size={16} aria-hidden /> ট্রেনিং ডেটা এক্সপোর্ট</button>
      {stats.synthetic && <DemoResult />}
      {msg && <p role="status" className="mt-2 text-xs leading-relaxed text-slate-600">{msg}</p>}
    </section>
  );
}

/** Measured by `python -m acne.train_bd --demo`: the whole process, run for real on the drawn faces. */
function DemoResult() {
  const r = demoTraining, f = (n: number) => n.toLocaleString("bn-BD", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  return (
    <div className="mt-4 border-t border-surface-200 pt-3 text-xs text-slate-600" data-testid="demo-training">
      <h3 className="font-semibold text-navy-950">ট্রেনিংয়ের মহড়া</h3>
      <table className="mt-1 w-full tabular-nums">
        <thead><tr className="text-left"><th className="font-normal" /><th className="font-medium">আগের</th><th className="font-medium">নতুন</th></tr></thead>
        <tbody>
          <tr><td>ব্রণ ধরার স্কোর (AP)</td><td>{f(r.old_ap)}</td><td><b>{f(r.new_ap)}</b></td></tr>
          <tr><td>গণনায় গড় ভুল</td><td>{f(r.old_count_mae)}</td><td><b>{f(r.new_count_mae)}</b></td></tr>
        </tbody>
      </table>
      <p className="mt-1 leading-relaxed">{bn(r.people)}টি আঁকা মুখে শেখানো ও মাপা, {bn(r.test_people)}টি আলাদা রেখে। প্রক্রিয়াটি চলে তা দেখায়; আসল ত্বকে কেমন করবে তা নয়।</p>
    </div>
  );
}

const GOAL: Record<Gap["key"], string> = { train: "শেখানোর জন্য", val: "যাচাইয়ের জন্য", test: "শেষ পরীক্ষার জন্য", tone: "ত্বকের রঙ" };

/** People still needed before a first model may be trained and judged. */
function Goals({ stats }: { stats: LabelingStats }) {
  const { ready, goals } = readiness(stats.readyPeople);
  return (
    <div className="mt-4 border-t border-surface-200 pt-3" data-testid="training-goals">
      <h3 className="text-xs font-semibold">{ready ? "মডেল শেখানোর মতো তথ্য হয়েছে" : "মডেল শেখাতে আরও মানুষ দরকার"}</h3>
      <ul className="mt-2 space-y-2 text-xs text-slate-600">
        {goals.map((g) => (
          <li key={g.key + (g.tone ?? "")}>
            <span className="flex justify-between"><span>{GOAL[g.key]}{g.tone && ` ${bn(g.tone)}`}</span><span>{bn(g.have)}/{bn(g.need)} জন</span></span>
            <span className="mt-1 block h-1.5 overflow-hidden rounded-full bg-surface-100"><span className={cn("block h-full rounded-full", g.have >= g.need ? "bg-teal-600" : "bg-amber")} style={{ width: `${Math.min(100, (g.have / g.need) * 100)}%` }} /></span>
          </li>
        ))}
      </ul>
    </div>
  );
}

function Editor({ sample, onSaved }: { sample: SampleView; onSaved: () => Promise<void> }) {
  const mine = sample.myLabel;
  const [lesions, setLesions] = useState<Lesion[]>(mine?.lesions ?? []);
  const [cls, setCls] = useState<LesionClass>("papule");
  const [selected, setSelected] = useState<number | null>(null);
  const [showAi, setShowAi] = useState(false);
  const [usable, setUsable] = useState(mine?.usable ?? true);
  const [severity, setSeverity] = useState<number | null>(mine?.severity ?? null);
  const [fitz, setFitz] = useState<number | null>(mine?.fitzpatrick ?? null);
  const [note, setNote] = useState(mine?.note ?? "");
  const [state, setState] = useState<"idle" | "busy" | "error">("idle");

  // suggestions already covered by a mark disappear
  const suggestions = useMemo(() => {
    if (!showAi) return [];
    const taken = new Set(matchLesions(lesions, sample.aiLesions).map(([, j]) => j));
    return sample.aiLesions.filter((_, i) => !taken.has(i));
  }, [showAi, lesions, sample.aiLesions]);

  const remove = useCallback(() => {
    if (selected === null) return;
    setLesions((l) => l.filter((_, i) => i !== selected));
    setSelected(null);
  }, [selected]);
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.key === "Delete" || e.key === "Backspace") && !(e.target instanceof HTMLTextAreaElement)) remove();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [remove]);

  const pick = (c: LesionClass) => {
    setCls(c);
    if (selected !== null) setLesions((l) => l.map((x, i) => (i === selected ? { ...x, cls: c } : x)));
  };
  const complete = !usable || (severity !== null && fitz !== null);
  const save = async () => {
    if (!complete) return;
    setState("busy");
    const body: LabelInput = { usable, severity: severity ?? 0, fitzpatrick: fitz ?? 4, lesions: usable ? lesions : [], note };
    const res = await fetch(`/api/labeling/samples/${sample.id}/labels`, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(body) }).catch(() => null);
    if (!res?.ok) return setState("error");
    setState("idle");
    await onSaved();
  };
  const chip = (on: boolean) => cn("rounded-xl border px-3 text-sm", on ? "border-navy-950 bg-navy-950 text-white" : "border-surface-200 bg-white");

  return (
    <div className="grid items-start gap-6 xl:grid-cols-[minmax(0,560px)_1fr]">
      <div>
        <LesionCanvas src={`/api/labeling/samples/${sample.id}/image`} lesions={lesions} suggestions={suggestions} cls={cls} selected={selected}
          onSelect={setSelected} onChange={setLesions} onAccept={(i) => { setLesions((l) => [...l, { ...suggestions[i], cls }]); setSelected(lesions.length); }} />
        <p className="mt-2 text-xs text-slate-500">ক্লিক: নতুন চিহ্ন। চেপে টানুন: আকার বড়। চিহ্নে ক্লিক: বাছাই, তারপর ধরন বদলান বা মুছুন।</p>
      </div>
      <div className="space-y-5 text-sm">
        <p className="text-slate-600">
          {sample.synthetic ? <b className="rounded-full bg-amber-light px-3 py-1 text-amber-900">আঁকা নমুনা, আসল মডেলে যাবে না</b> : <>{DIVISION_BN[sample.division as keyof typeof DIVISION_BN]} · বয়স {sample.ageBand.replace(/\d/g, (d) => bn(Number(d)))}</>}
          <span className="ml-2">{STATUS[sample.status]} · লেবেল {bn(sample.labelCount)}টি</span>
        </p>

        <fieldset disabled={!usable} className="disabled:opacity-40">
          <legend className="mb-2 font-semibold">চিহ্নের ধরন <span className="font-normal text-slate-500">({bn(lesions.length)}টি চিহ্ন)</span></legend>
          <div className="flex flex-wrap gap-2">
            {LESION_CLASSES.map((c) => (
              <button key={c} onClick={() => pick(c)} aria-pressed={cls === c} className={cn(chip(cls === c), "flex items-center gap-2")}><span className="h-3 w-3 rounded-full border border-slate-500" style={{ background: CLASS_INFO[c].color }} />{CLASS_INFO[c].bn}</button>
            ))}
          </div>
          <div className="mt-2 flex flex-wrap gap-2">
            <button onClick={remove} disabled={selected === null} className={cn(chip(false), "flex items-center gap-1 disabled:opacity-40")}><Trash2 size={14} aria-hidden /> মুছুন</button>
            <button onClick={() => { setLesions((l) => l.slice(0, -1)); setSelected(null); }} disabled={!lesions.length} className={cn(chip(false), "flex items-center gap-1 disabled:opacity-40")}><Undo2 size={14} aria-hidden /> শেষেরটি ফেরান</button>
            <button onClick={() => setShowAi((s) => !s)} aria-pressed={showAi} disabled={!sample.aiLesions.length} className={cn(chip(showAi), "flex items-center gap-1 disabled:opacity-40")}><Sparkles size={14} aria-hidden /> এআই প্রস্তাব ({bn(sample.aiLesions.length)})</button>
          </div>
          <p className="mt-1 text-xs text-slate-500">আগে নিজে চিহ্ন দিন, তারপর এআই প্রস্তাব মেলান। ড্যাশ দেওয়া গোলে ক্লিক করলে সেটি বাছাই করা ধরনে যুক্ত হয়।</p>
        </fieldset>

        <fieldset disabled={!usable} className="disabled:opacity-40">
          <legend className="mb-2 font-semibold">ব্রণের তীব্রতা</legend>
          <div className="flex flex-wrap gap-2">{SEVERITY.map((s, i) => <button key={s} onClick={() => setSeverity(i)} aria-pressed={severity === i} className={chip(severity === i)}>{s}</button>)}</div>
        </fieldset>
        <fieldset disabled={!usable} className="disabled:opacity-40">
          <legend className="mb-2 font-semibold">ত্বকের রঙ (ফিটজপ্যাট্রিক)</legend>
          <div className="flex flex-wrap gap-2">{TONE.map((c, i) => <button key={c} onClick={() => setFitz(i + 1)} aria-pressed={fitz === i + 1} className={cn(chip(fitz === i + 1), "flex items-center gap-2")}><span className="h-4 w-4 rounded" style={{ background: c }} />{bn(i + 1)}</button>)}</div>
        </fieldset>
        <label className="flex min-h-10 items-center gap-3"><input type="checkbox" checked={!usable} onChange={(e) => setUsable(!e.target.checked)} className="h-5 w-5 accent-teal-600" /> ছবিটি লেবেল করার যোগ্য নয় (ঝাপসা, অন্ধকার, মেকআপ)</label>
        <label className="block text-slate-600">নোট (ঐচ্ছিক)<textarea value={note} onChange={(e) => setNote(e.target.value)} maxLength={300} rows={2} className="mt-1 block w-full rounded-xl border border-surface-200 bg-white p-3 text-navy-950" /></label>
        <button onClick={() => void save()} disabled={!complete || state === "busy"} className="w-full rounded-xl bg-teal-600 font-semibold text-white disabled:opacity-40">{state === "busy" ? "জমা হচ্ছে…" : "জমা দিন ও পরেরটি"}</button>
        {!complete && <p className="text-xs text-slate-500">জমা দিতে তীব্রতা ও ত্বকের রঙ বেছে নিন।</p>}
        {state === "error" && <p role="alert" className="text-coral-dark">জমা হয়নি। আবার চেষ্টা করুন।</p>}
      </div>
    </div>
  );
}
