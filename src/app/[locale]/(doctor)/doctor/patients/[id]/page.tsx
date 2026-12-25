"use client";

import Link from "next/link";
import { useParams } from "next/navigation";
import { useMemo, useState } from "react";
import { ArrowLeft, Bot, Send, Sparkles, Sun, Moon, Plus, X, AlertOctagon, CheckCircle2 } from "lucide-react";
import type { Consultation, DailyRecord, DoctorBrief, PatientSummary, RoutineChange } from "@/contracts";
import { useClinic } from "@/hooks/useClinic";
import { DailyBars, MetricChart } from "@/components/doctor/charts";
import { REASON_EN, StatusChip, TrendTag } from "@/components/doctor/status";

type Day = DailyRecord & { symptomIndex: number | null };
interface Block { id: string; nameEn: string; nameBn: string; category: string; periods: ("morning" | "evening")[] }
interface Detail {
  patient: { id: string; displayName: string; age?: number; sex?: string; cityId: string; skinTendency: string; mainConcern: string; synthetic: boolean; live: boolean };
  summary: PatientSummary;
  routine: { changedAt: string; steps: { id: string; blockId: string; period: "morning" | "evening"; addedBy: "system" | "doctor"; nameEn: string }[] };
}

const fmtDate = (iso: string) => new Date(`${iso}T00:00:00Z`).toLocaleDateString("en-GB", { weekday: "short", day: "numeric", month: "short", timeZone: "UTC" });

export default function PatientPage() {
  const { id } = useParams<{ id: string }>();
  const detail = useClinic<Detail>(`/api/v1/patients/${id}`, 5000);
  const timeline = useClinic<{ days: Day[] }>(`/api/v1/patients/${id}/timeline?days=30`, 5000);
  const consults = useClinic<{ consultations: Consultation[] }>(`/api/v1/patients/${id}/consultations`);
  const blocks = useClinic<{ blocks: Block[] }>("/api/v1/blocks");
  const [selected, setSelected] = useState<number | null>(null);

  const days = useMemo(() => timeline.data?.days ?? [], [timeline.data]);
  const day = selected !== null ? days[selected] : days[days.length - 1];

  if (detail.error === "404") return <p>Patient not found. <Link className="underline" href="/bn/doctor">Back</Link></p>;
  if (!detail.data || !timeline.data) return <p className="text-sm text-[#666666]">Loading…</p>;
  const { patient: p, summary: s, routine } = detail.data;
  const pts = (pick: (d: Day) => number | undefined | null) => days.map((d) => ({ date: d.date, value: pick(d) ?? null }));
  const asOf = days.length ? days[days.length - 1].date : routine.changedAt; // the record's own "today"
  const freezeDaysLeft = Math.max(0, 14 - Math.floor((Date.parse(`${asOf}T00:00:00Z`) - Date.parse(`${routine.changedAt}T00:00:00Z`)) / 86_400_000));

  return (
    <div className="space-y-5">
      <Link href="/bn/doctor" className="inline-flex items-center gap-1 text-sm text-[#666666] hover:text-[#191919]"><ArrowLeft size={14} /> All patients</Link>

      <section className="flex flex-wrap items-start gap-4 rounded-2xl bg-white p-5 ring-1 ring-black/10">
        <div className="min-w-[16rem] flex-1">
          <div className="flex items-center gap-2">
            <h1 className="text-2xl font-semibold">{p.displayName}</h1>
            {p.synthetic && <span className="rounded-full bg-[#f0f0f0] px-2 py-0.5 text-[11px] text-[#666666]">synthetic</span>}
            {p.live && <span className="rounded-full bg-[#13B8A6] px-2 py-0.5 text-[11px] font-semibold text-white">live from app</span>}
          </div>
          <p className="text-sm text-[#666666]">{[p.age && `${p.age}${p.sex ?? ""}`, p.cityId, `${p.skinTendency} skin`, `${s.daysTracked} days tracked`].filter(Boolean).join(" · ")}</p>
          <p className="mt-2 text-sm"><span className="text-[#666666]">Concern:</span> {p.mainConcern}</p>
        </div>
        <div className="space-y-1 text-right">
          <StatusChip status={s.status} />
          <div className="text-xs text-[#666666]">{s.reasons.map((r) => REASON_EN[r] ?? r).join("; ")}</div>
          <div className="flex items-center justify-end gap-3 text-sm"><TrendTag trend={s.trend} /> <span className="tabular-nums">{s.adherence7d}% adherence (7d)</span></div>
        </div>
      </section>

      {/* day by day */}
      <section className="grid gap-4 lg:grid-cols-3">
        <div className="lg:col-span-2">
          <DailyBars title="Routine adherence per day (%) · click a day" points={pts((d) => (d.checkedIn ? d.adherencePct : null))} onSelect={setSelected} selected={selected} />
        </div>
        {day && <DayCard day={day} />}
      </section>

      <section className="grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-3">
        <MetricChart title="Skin pH" points={pts((d) => d.sensor?.ph)} band={[4.7, 5.5]} digits={2} />
        <MetricChart title="Water loss (TEWL)" unit="g/m²h" points={pts((d) => d.sensor?.tewl)} band={[5, 15]} />
        <MetricChart title="Hydration" unit="AU" points={pts((d) => d.sensor?.hydration)} band={[35, 75]} digits={0} />
        <MetricChart title="Redness (erythema index)" points={pts((d) => d.sensor?.erythema)} band={[0, 15]} />
        <MetricChart title="Acne lesions (camera)" points={pts((d) => d.scan?.acneCount)} digits={0} />
        <MetricChart title="Symptom index (lower is better)" points={pts((d) => d.symptomIndex)} digits={0} />
      </section>

      <section className="grid gap-4 lg:grid-cols-3">
        <div className="rounded-2xl bg-white p-5 ring-1 ring-black/10">
          <h2 className="text-sm font-semibold">Current routine</h2>
          <p className="mb-3 text-xs text-[#666666]">since {routine.changedAt}{freezeDaysLeft ? ` · 14-day evaluation window: ${freezeDaysLeft} days left` : ""}</p>
          {(["morning", "evening"] as const).map((period) => (
            <div key={period} className="mb-3">
              <div className="mb-1 flex items-center gap-1 text-xs font-medium text-[#666666]">{period === "morning" ? <Sun size={12} /> : <Moon size={12} />} {period}</div>
              <ol className="space-y-1">
                {routine.steps.filter((x) => x.period === period).map((x, i) => (
                  <li key={x.id} className="flex items-center gap-2 text-sm">
                    <span className="grid h-5 w-5 place-items-center rounded-full bg-[#f0f0f0] text-[10px] tabular-nums">{i + 1}</span>
                    {x.nameEn}
                    {x.addedBy === "doctor" && <span className="rounded-full bg-teal-50 px-1.5 text-[10px] text-teal-800 ring-1 ring-teal-200">doctor</span>}
                  </li>
                ))}
              </ol>
            </div>
          ))}
        </div>
        <div className="lg:col-span-2">
          <Consult patientId={id} blocks={blocks.data?.blocks ?? []} routine={routine.steps} onSent={() => { void consults.reload(); void detail.reload(); }} />
        </div>
      </section>

      <section className="rounded-2xl bg-white p-5 ring-1 ring-black/10">
        <h2 className="mb-3 text-sm font-semibold">Consultation history</h2>
        {(consults.data?.consultations ?? []).length === 0 ? <p className="text-sm text-[#666666]">No consultations yet.</p> : (
          <ul className="space-y-3">
            {consults.data!.consultations.map((c) => (
              <li key={c.id} className="rounded-xl bg-[#fafafa] p-3 text-sm">
                <div className="flex flex-wrap items-center gap-2 text-xs text-[#666666]">
                  <span className="font-medium text-[#191919]">{c.doctor}</span> · {new Date(c.createdAt).toLocaleString("en-GB")}
                  {c.aiAssisted && <span className="inline-flex items-center gap-1 rounded-full bg-violet-50 px-2 text-violet-800 ring-1 ring-violet-200"><Bot size={11} /> AI-assisted</span>}
                  {c.acceptedAt ? <span className="inline-flex items-center gap-1 text-[#006c10]"><CheckCircle2 size={12} /> accepted by patient</span> : <span>awaiting patient</span>}
                </div>
                <p className="mt-1"><b>Assessment:</b> {c.assessment}</p>
                <p><b>Plan:</b> {c.plan}</p>
                {c.routineChanges.length > 0 && <p className="text-xs text-[#666666]">Routine: {c.routineChanges.map((r) => `${r.action} ${r.blockId} (${r.period})`).join(", ")} · follow up in {c.followUpDays} days</p>}
              </li>
            ))}
          </ul>
        )}
      </section>
    </div>
  );
}

function DayCard({ day }: { day: Day }) {
  const row = (k: string, v: string | number | undefined | null) => (v === undefined || v === null ? null : (
    <div className="flex justify-between border-b border-black/5 py-1 text-sm"><span className="text-[#666666]">{k}</span><span className="tabular-nums">{v}</span></div>
  ));
  return (
    <div className="rounded-2xl bg-white p-4 ring-1 ring-black/10">
      <div className="mb-2 flex items-center justify-between">
        <h2 className="text-sm font-semibold">{fmtDate(day.date)}</h2>
        <StatusChip status={day.decisionState} size="sm" />
      </div>
      {day.redFlags.length > 0 && (
        <p className="mb-2 flex items-center gap-1 rounded-lg bg-red-50 px-2 py-1 text-xs text-[#a11d1e]"><AlertOctagon size={12} /> Red flag: {day.redFlags.join(", ")}</p>
      )}
      {day.note && <p className="mb-2 rounded-lg bg-[#fafafa] p-2 text-xs">Patient note: “{day.note}”</p>}
      {row("Checked in", day.checkedIn ? "yes" : "no")}
      {day.checkedIn && row("Steps done", `${day.stepsDone.length}/${day.stepsPlanned} (${day.adherencePct}%)`)}
      {day.checkedIn && row("Irritation", `${day.irritation}/3`)}
      {row("pH", day.sensor?.ph?.toFixed(2))}
      {row("TEWL", day.sensor?.tewl !== undefined ? `${day.sensor.tewl} g/m²h` : undefined)}
      {row("Hydration", day.sensor?.hydration !== undefined ? `${Math.round(day.sensor.hydration)} AU` : undefined)}
      {row("Erythema", day.sensor?.erythema)}
      {row("Acne lesions", day.scan?.acneCount)}
      {row("Probe", day.sensor ? (day.sensor.source === "sim" ? "simulator" : "Bluetooth probe") : undefined)}
      {!day.sensor && !day.scan && <p className="mt-2 text-xs text-[#666666]">No probe reading or scan this day.</p>}
    </div>
  );
}

function Consult({ patientId, blocks, routine, onSent }: { patientId: string; blocks: Block[]; routine: Detail["routine"]["steps"]; onSent: () => void }) {
  const [brief, setBrief] = useState<(DoctorBrief & { fallbackReason?: string }) | null>(null);
  const [briefBusy, setBriefBusy] = useState(false);
  const [doctor, setDoctor] = useState("Dr. Demo");
  const [assessment, setAssessment] = useState("");
  const [plan, setPlan] = useState("");
  const [message, setMessage] = useState("");
  const [changes, setChanges] = useState<RoutineChange[]>([]);
  const [followUp, setFollowUp] = useState(7);
  const [usedAi, setUsedAi] = useState(false);
  const [draft, setDraft] = useState<RoutineChange>({ action: "add", blockId: "ceramide-moisturizer", period: "evening" });
  const [sending, setSending] = useState(false);
  const [sent, setSent] = useState<string | null>(null);
  const nameOf = (bid: string) => blocks.find((b) => b.id === bid)?.nameEn ?? bid;

  const askAi = async () => {
    setBriefBusy(true);
    try {
      const res = await fetch(`/api/v1/patients/${patientId}/ai-brief`, { method: "POST" });
      setBrief(res.ok ? (await res.json()).brief : null);
    } finally {
      setBriefBusy(false);
    }
  };
  const applySuggestion = (r: DoctorBrief["routineSuggestions"][number]) => {
    setUsedAi(true);
    setChanges((c) => (c.some((x) => x.blockId === r.blockId && x.period === r.period) ? c : [...c, { action: r.action, blockId: r.blockId, period: r.period, note: r.rationale.slice(0, 200) }]));
  };
  const applySummary = () => {
    if (!brief) return;
    setUsedAi(true);
    setAssessment([brief.summary, ...brief.concerns.map((c) => `- ${c}`)].join("\n").slice(0, 2000));
  };
  const send = async () => {
    setSending(true);
    try {
      const res = await fetch(`/api/v1/patients/${patientId}/consultations`, {
        method: "POST", headers: { "content-type": "application/json" },
        body: JSON.stringify({ doctor, assessment, plan, messageToPatient: message || undefined, routineChanges: changes, followUpDays: followUp, aiAssisted: usedAi }),
      });
      if (res.ok) {
        setSent("Sent to the patient's app.");
        setAssessment(""); setPlan(""); setMessage(""); setChanges([]); setUsedAi(false);
        onSent();
      } else {
        setSent(`Could not send (${res.status}).`);
      }
    } finally {
      setSending(false);
    }
  };

  return (
    <div className="space-y-4">
      <div className="rounded-2xl bg-white p-5 ring-1 ring-black/10">
        <div className="flex items-center justify-between">
          <h2 className="flex items-center gap-2 text-sm font-semibold"><Sparkles size={16} className="text-violet-600" /> AI decision support</h2>
          <button onClick={askAi} disabled={briefBusy} className="rounded-lg bg-violet-600 px-3 py-1.5 text-sm font-medium text-white disabled:opacity-60">
            {briefBusy ? "Analysing 30 days…" : brief ? "Refresh brief" : "Generate brief"}
          </button>
        </div>
        {!brief && !briefBusy && <p className="mt-2 text-sm text-[#666666]">Summarises the last 30 days, cites the evidence, and suggests questions and routine changes. Suggestions only fill the form when you click them.</p>}
        {brief && (
          <div className="mt-3 space-y-3 text-sm">
            <p className="text-xs text-[#666666]">
              {brief.source === "claude" ? `Claude (${brief.model})` : `Rule-based summary (AI offline${brief.fallbackReason ? `: ${brief.fallbackReason}` : ""})`} · confidence {brief.confidence}
              {brief.referralNeeded && <span className="ml-2 font-semibold text-[#a11d1e]">· in-person review recommended</span>}
            </p>
            <p>{brief.summary}</p>
            {brief.trendFindings.length > 0 && (
              <div><h3 className="text-xs font-semibold text-[#666666]">Trends</h3>
                <ul className="list-disc pl-5">{brief.trendFindings.map((f, i) => <li key={i}>{f.finding} <span className="text-xs text-[#666666]">({f.evidence})</span></li>)}</ul>
              </div>
            )}
            {brief.concerns.length > 0 && (
              <div><h3 className="text-xs font-semibold text-[#666666]">Concerns</h3><ul className="list-disc pl-5">{brief.concerns.map((c, i) => <li key={i}>{c}</li>)}</ul></div>
            )}
            {brief.suggestedQuestions.length > 0 && (
              <div><h3 className="text-xs font-semibold text-[#666666]">Ask the patient</h3><ul className="list-disc pl-5">{brief.suggestedQuestions.map((q, i) => <li key={i}>{q}</li>)}</ul></div>
            )}
            {brief.routineSuggestions.length > 0 && (
              <div><h3 className="text-xs font-semibold text-[#666666]">Routine suggestions</h3>
                <ul className="space-y-1">{brief.routineSuggestions.map((r, i) => (
                  <li key={i} className="flex items-center justify-between gap-2 rounded-lg bg-[#fafafa] px-2 py-1">
                    <span><b>{r.action}</b> {nameOf(r.blockId)} ({r.period}) <span className="text-xs text-[#666666]">: {r.rationale}</span></span>
                    <button onClick={() => applySuggestion(r)} className="rounded-md px-2 py-0.5 text-xs font-medium text-violet-700 ring-1 ring-violet-200 hover:bg-violet-50">Use</button>
                  </li>
                ))}</ul>
              </div>
            )}
            <button onClick={applySummary} className="text-xs font-medium text-violet-700 underline">Use summary as the assessment</button>
          </div>
        )}
      </div>

      <div className="rounded-2xl bg-white p-5 ring-1 ring-black/10">
        <h2 className="mb-3 text-sm font-semibold">Consultation</h2>
        <div className="grid gap-3 md:grid-cols-2">
          <label className="text-xs text-[#666666]">Doctor<input value={doctor} onChange={(e) => setDoctor(e.target.value)} className="mt-1 block w-full rounded-lg border border-black/15 px-2 py-1.5 text-sm text-[#191919]" /></label>
          <label className="text-xs text-[#666666]">Follow up in (days)<input type="number" min={1} max={90} value={followUp} onChange={(e) => setFollowUp(Number(e.target.value) || 7)} className="mt-1 block w-full rounded-lg border border-black/15 px-2 py-1.5 text-sm text-[#191919]" /></label>
          <label className="text-xs text-[#666666] md:col-span-2">Assessment<textarea value={assessment} onChange={(e) => setAssessment(e.target.value)} rows={3} className="mt-1 block w-full rounded-lg border border-black/15 px-2 py-1.5 text-sm text-[#191919]" /></label>
          <label className="text-xs text-[#666666] md:col-span-2">Plan<textarea value={plan} onChange={(e) => setPlan(e.target.value)} rows={2} className="mt-1 block w-full rounded-lg border border-black/15 px-2 py-1.5 text-sm text-[#191919]" /></label>
          <label className="text-xs text-[#666666] md:col-span-2">Message to the patient (shown in their app; Bengali is fine)<textarea value={message} onChange={(e) => setMessage(e.target.value)} rows={2} placeholder="যেমন: এক্সফোলিয়েন্ট ৭ দিন বন্ধ রাখুন, রাতে সেরামাইড ক্রিম দিন।" className="mt-1 block w-full rounded-lg border border-black/15 px-2 py-1.5 text-sm text-[#191919]" /></label>
        </div>

        <div className="mt-3">
          <div className="text-xs text-[#666666]">Routine changes</div>
          <div className="mt-1 flex flex-wrap items-center gap-2">
            <select
              value={draft.action}
              onChange={(e) => {
                const action = e.target.value as RoutineChange["action"];
                // pause/remove only make sense for blocks already in the routine: keep the selection valid
                const options = action === "add" ? blocks : blocks.filter((b) => routine.some((s) => s.blockId === b.id));
                const blockId = options.some((b) => b.id === draft.blockId) ? draft.blockId : options[0]?.id ?? draft.blockId;
                const period = action === "add" ? draft.period : routine.find((s) => s.blockId === blockId)?.period ?? draft.period;
                setDraft({ action, blockId, period });
              }}
              className="rounded-lg border border-black/15 px-2 py-1 text-sm"
            >
              <option value="add">add</option><option value="pause">pause</option><option value="remove">remove</option>
            </select>
            <select value={draft.blockId} onChange={(e) => setDraft({ ...draft, blockId: e.target.value })} className="rounded-lg border border-black/15 px-2 py-1 text-sm">
              {(draft.action === "add" ? blocks : blocks.filter((b) => routine.some((s) => s.blockId === b.id))).map((b) => <option key={b.id} value={b.id}>{b.nameEn}</option>)}
            </select>
            <select value={draft.period} onChange={(e) => setDraft({ ...draft, period: e.target.value as RoutineChange["period"] })} className="rounded-lg border border-black/15 px-2 py-1 text-sm">
              <option value="morning">morning</option><option value="evening">evening</option>
            </select>
            <button onClick={() => setChanges((c) => [...c, draft])} className="inline-flex items-center gap-1 rounded-lg px-2 py-1 text-sm ring-1 ring-black/15 hover:bg-[#fafafa]"><Plus size={14} /> Add change</button>
          </div>
          <ul className="mt-2 flex flex-wrap gap-2">
            {changes.map((c, i) => (
              <li key={i} className="inline-flex items-center gap-1 rounded-full bg-[#f0f0f0] px-2 py-0.5 text-xs">
                {c.action} {nameOf(c.blockId)} ({c.period})
                <button aria-label="remove change" onClick={() => setChanges((x) => x.filter((_, k) => k !== i))}><X size={12} /></button>
              </li>
            ))}
          </ul>
        </div>

        <div className="mt-4 flex items-center gap-3">
          <button onClick={send} disabled={sending || !assessment.trim() || !plan.trim() || !doctor.trim()} className="inline-flex items-center gap-2 rounded-lg bg-[#13B8A6] px-4 py-2 text-sm font-semibold text-white disabled:opacity-50">
            <Send size={14} /> {sending ? "Sending…" : "Send to patient"}
          </button>
          {usedAi && <span className="inline-flex items-center gap-1 text-xs text-violet-700"><Bot size={12} /> will be recorded as AI-assisted</span>}
          {sent && <span className="text-xs text-[#666666]">{sent}</span>}
        </div>
      </div>
    </div>
  );
}
