"use client";

import Link from "next/link";
import { Radio, Users, AlertOctagon, ClipboardList, Activity } from "lucide-react";
import type { CohortStats, PatientSummary } from "@/contracts";
import { useClinic } from "@/hooks/useClinic";
import { DailyBars, SegmentedBar, Sparkline } from "@/components/doctor/charts";
import { REASON_EN, STATUS, StatusChip, TrendTag } from "@/components/doctor/status";

const CITY: Record<string, string> = { dhaka: "Dhaka", chittagong: "Chattogram", sylhet: "Sylhet", rajshahi: "Rajshahi", khulna: "Khulna", barishal: "Barishal" };

function Tile({ label, value, sub, Icon, tone }: { label: string; value: string | number; sub?: string; Icon: typeof Users; tone?: string }) {
  return (
    <div className="rounded-2xl bg-white p-4 ring-1 ring-black/10">
      <div className="flex items-center gap-2 text-xs text-[#666666]"><Icon size={14} aria-hidden /> {label}</div>
      <div className="mt-1 text-3xl font-semibold tabular-nums" style={{ color: tone ?? "#191919" }}>{value}</div>
      {sub && <div className="text-xs text-[#666666]">{sub}</div>}
    </div>
  );
}

const since = (iso: string | null) => {
  if (!iso) return "";
  const s = Math.max(0, Math.round((Date.now() - Date.parse(iso)) / 1000));
  return s < 60 ? "shared just now" : s < 3600 ? `shared ${Math.round(s / 60)} min ago` : `shared ${Math.round(s / 3600)} h ago`;
};

export default function DoctorDashboard() {
  const stats = useClinic<{ stats: CohortStats }>("/api/v1/stats", 5000);
  const list = useClinic<{ patients: PatientSummary[] }>("/api/v1/patients", 5000);
  const s = stats.data?.stats;
  const patients = list.data?.patients ?? [];

  if (stats.error || list.error) return <p className="text-sm text-red-700">Could not load the clinic data ({stats.error ?? list.error}).</p>;
  if (!s) return <p className="text-sm text-[#666666]">Loading patients…</p>;

  const groups = (["good", "warning", "serious", "critical"] as const).map((g) => {
    const states = Object.entries(STATUS).filter(([, v]) => v.group === g);
    const meta = states[0][1];
    return {
      label: { good: "On track", warning: "Watch / needs data", serious: "Review", critical: "Refer now" }[g],
      value: states.reduce((n, [k]) => n + (s.statusCounts[k as PatientSummary["status"]] ?? 0), 0),
      color: meta.color,
      icon: <meta.Icon size={12} aria-hidden />,
    };
  });

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-semibold">Patients</h1>
        <p className="text-sm text-[#666666]">Day-by-day skin tracking from the SkinMap app and probe. Sorted by urgency.</p>
      </div>

      <section className="grid grid-cols-2 gap-3 md:grid-cols-5">
        <Tile label="Patients" value={s.patients} sub={s.livePatients ? `${s.livePatients} live from the app` : "all synthetic"} Icon={Users} />
        <Tile label="Need review" value={s.needsReview} sub="red flag, worsening or coral" Icon={ClipboardList} tone={s.needsReview ? "#a11d1e" : undefined} />
        <Tile label="Red flags (7 days)" value={s.redFlags7d} Icon={AlertOctagon} tone={s.redFlags7d ? "#a11d1e" : undefined} />
        <Tile label="Mean adherence (7 days)" value={`${s.meanAdherence7d}%`} Icon={Activity} />
        <Tile label="Trend" value={`${s.trendCounts.improving} ↓  ${s.trendCounts.worsening} ↑`} sub="improving · worsening (symptom index)" Icon={Activity} />
      </section>

      <section className="grid gap-4 lg:grid-cols-3">
        <div className="rounded-2xl bg-white p-4 ring-1 ring-black/10">
          <h2 className="mb-3 text-sm font-semibold">Status today</h2>
          <SegmentedBar parts={groups} />
          <dl className="mt-4 grid grid-cols-3 gap-2 text-xs text-[#666666]">
            <div><dt>Avg pH (7d)</dt><dd className="text-base font-semibold text-[#191919] tabular-nums">{s.avgPh7d ?? "–"}</dd></div>
            <div><dt>Avg TEWL (7d)</dt><dd className="text-base font-semibold text-[#191919] tabular-nums">{s.avgTewl7d ?? "–"}</dd></div>
            <div><dt>Acne change</dt><dd className="text-base font-semibold text-[#191919] tabular-nums">{s.acneChangeMean === null ? "–" : `${s.acneChangeMean > 0 ? "+" : ""}${s.acneChangeMean}`}</dd></div>
          </dl>
        </div>
        <div className="lg:col-span-2">
          <DailyBars title="Cohort routine adherence per day (%)" points={s.adherenceSeries.map((p) => ({ date: p.date, value: p.mean }))} />
        </div>
      </section>

      <section className="overflow-hidden rounded-2xl bg-white ring-1 ring-black/10">
        <table className="w-full text-sm">
          <thead className="bg-[#fafafa] text-left text-xs text-[#666666]">
            <tr>
              <th className="px-4 py-2 font-medium">Patient</th>
              <th className="px-4 py-2 font-medium">Status</th>
              <th className="px-4 py-2 font-medium">Why</th>
              <th className="px-4 py-2 font-medium">Symptom index (14 days)</th>
              <th className="px-4 py-2 font-medium">Trend</th>
              <th className="px-4 py-2 text-right font-medium">Adherence 7d</th>
              <th className="px-4 py-2 text-right font-medium">Last active</th>
            </tr>
          </thead>
          <tbody>
            {patients.map((p) => (
              <tr key={p.id} className={`border-t border-black/5 hover:bg-[#f9fafb] ${p.live ? "bg-teal-50/60" : ""}`}>
                <td className="px-4 py-3">
                  <Link href={`/bn/doctor/patients/${p.id}`} className="font-medium text-[#191919] hover:underline">{p.displayName}</Link>
                  {p.live && <span className="ml-2 inline-flex items-center gap-1 rounded-full bg-[#13B8A6] px-2 py-0.5 text-[10px] font-semibold text-white"><Radio size={10} aria-hidden /> LIVE · {since(p.sharedAt)}</span>}
                  {p.needsReview && <span className="ml-2 rounded-full bg-red-50 px-2 py-0.5 text-[10px] font-semibold text-[#a11d1e] ring-1 ring-red-200">needs review</span>}
                  <div className="text-xs text-[#666666]">
                    {[p.age && `${p.age}${p.sex ?? ""}`, CITY[p.cityId] ?? p.cityId, p.skinTendency, p.synthetic ? "synthetic" : null].filter(Boolean).join(" · ")}
                  </div>
                </td>
                <td className="px-4 py-3"><StatusChip status={p.status} size="sm" /></td>
                <td className="max-w-[16rem] px-4 py-3 text-xs text-[#666666]">{p.reasons.map((r) => REASON_EN[r] ?? r).join("; ") || "–"}{p.redFlags7d ? ` · ${p.redFlags7d} red flag(s)` : ""}</td>
                <td className="px-4 py-3"><Sparkline values={p.spark} /></td>
                <td className="px-4 py-3"><TrendTag trend={p.trend} /></td>
                <td className="px-4 py-3 text-right tabular-nums">{p.daysTracked ? `${p.adherence7d}%` : "–"}</td>
                <td className="px-4 py-3 text-right text-xs text-[#666666] tabular-nums">{p.lastActivity ?? "–"}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </section>
      <p className="text-xs text-[#666666]">
        Symptom index = irritation ×15 + 2 per TEWL unit above 10 + 20 per pH unit above 5.0 + 1.5 per erythema unit above 10 + 1.2 per acne lesion. Lower is better; a demo heuristic, not a clinical score.
      </p>
    </div>
  );
}
