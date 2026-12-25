"use client";

import Link from "next/link";
import { Radio, Users, AlertOctagon, ClipboardList, Activity } from "lucide-react";
import type { CohortStats, PatientSummary } from "@/contracts";
import { useClinic } from "@/hooks/useClinic";
import { DailyBars, SegmentedBar, Sparkline } from "@/components/doctor/charts";
import { bnDigits as bn, formatBnDate } from "@/lib/format-bn";
import { CITY, REASON, SEX, SKIN, STATUS, StatusChip, TrendTag } from "@/components/doctor/status";

function Tile({ label, value, sub, Icon, tone }: { label: string; value: string | number; sub?: string; Icon: typeof Users; tone?: string }) {
  return (
    <div className="rounded-2xl bg-white p-4 ring-1 ring-black/10">
      <div className="flex items-center gap-2 text-xs text-[#666666]"><Icon size={14} aria-hidden /> {label}</div>
      <div className="mt-1 text-3xl font-semibold tabular-nums" style={{ color: tone ?? "#191919" }}>{bn(value)}</div>
      {sub && <div className="text-xs text-[#666666]">{sub}</div>}
    </div>
  );
}

const since = (iso: string | null) => {
  if (!iso) return "";
  const s = Math.max(0, Math.round((Date.now() - Date.parse(iso)) / 1000));
  return s < 60 ? "এইমাত্র এসেছে" : s < 3600 ? `${bn(Math.round(s / 60))} মিনিট আগে` : `${bn(Math.round(s / 3600))} ঘণ্টা আগে`;
};

export default function DoctorDashboard() {
  const stats = useClinic<{ stats: CohortStats }>("/api/v1/stats", 5000);
  const list = useClinic<{ patients: PatientSummary[] }>("/api/v1/patients", 5000);
  const s = stats.data?.stats;
  const patients = list.data?.patients ?? [];

  if (stats.error || list.error) return <p className="text-sm text-red-700">ক্লিনিকের তথ্য আনা যায়নি ({stats.error ?? list.error}).</p>;
  if (!s) return <p className="text-sm text-[#666666]">রোগীদের তথ্য আসছে…</p>;

  const groups = (["good", "warning", "serious", "critical"] as const).map((g) => {
    const states = Object.entries(STATUS).filter(([, v]) => v.group === g);
    const meta = states[0][1];
    return {
      label: { good: "ঠিক আছে", warning: "নজরে রাখুন / তথ্য কম", serious: "দেখা দরকার", critical: "এখনই দেখুন" }[g],
      value: states.reduce((n, [k]) => n + (s.statusCounts[k as PatientSummary["status"]] ?? 0), 0),
      color: meta.color,
      icon: <meta.Icon size={12} aria-hidden />,
    };
  });

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-semibold">রোগী</h1>
        <p className="text-sm text-[#666666]">স্কিনম্যাপ অ্যাপ ও প্রোব থেকে প্রতিদিনের তথ্য। যাঁকে আগে দেখা দরকার, তিনি ওপরে।</p>
      </div>

      <section className="grid grid-cols-2 gap-3 md:grid-cols-5">
        <Tile label="রোগী" value={s.patients} sub={s.livePatients ? `${bn(s.livePatients)} জন সরাসরি অ্যাপ থেকে` : "সবাই বানানো রোগী"} Icon={Users} />
        <Tile label="দেখা দরকার" value={s.needsReview} sub="বিপদের লক্ষণ বা অবনতি" Icon={ClipboardList} tone={s.needsReview ? "#a11d1e" : undefined} />
        <Tile label="বিপদের লক্ষণ (৭ দিন)" value={s.redFlags7d} Icon={AlertOctagon} tone={s.redFlags7d ? "#a11d1e" : undefined} />
        <Tile label="গড়ে রুটিন মানা (৭ দিন)" value={`${s.meanAdherence7d}%`} Icon={Activity} />
        <Tile label="গতি" value={`${s.trendCounts.improving} ↓  ${s.trendCounts.worsening} ↑`} sub="ভালো হচ্ছে ↓, খারাপ হচ্ছে ↑" Icon={Activity} />
      </section>

      <section className="grid gap-4 lg:grid-cols-3">
        <div className="rounded-2xl bg-white p-4 ring-1 ring-black/10">
          <h2 className="mb-3 text-sm font-semibold">আজকের অবস্থা</h2>
          <SegmentedBar parts={groups} />
          <dl className="mt-4 grid grid-cols-3 gap-2 text-xs text-[#666666]">
            <div><dt>গড় পিএইচ (৭ দিন)</dt><dd className="text-base font-semibold text-[#191919] tabular-nums">{bn(s.avgPh7d ?? "–")}</dd></div>
            <div><dt>গড় পানি হারানো (৭ দিন)</dt><dd className="text-base font-semibold text-[#191919] tabular-nums">{bn(s.avgTewl7d ?? "–")}</dd></div>
            <div><dt>ব্রণের পরিবর্তন</dt><dd className="text-base font-semibold text-[#191919] tabular-nums">{s.acneChangeMean === null ? "–" : bn(`${s.acneChangeMean > 0 ? "+" : ""}${s.acneChangeMean}`)}</dd></div>
          </dl>
        </div>
        <div className="lg:col-span-2">
          <DailyBars title="সবার রুটিন মানার গড়, দিনে (%)" points={s.adherenceSeries.map((p) => ({ date: p.date, value: p.mean }))} />
        </div>
      </section>

      <section className="overflow-hidden rounded-2xl bg-white ring-1 ring-black/10">
        <table className="w-full text-sm">
          <thead className="bg-[#fafafa] text-left text-xs text-[#666666]">
            <tr>
              <th className="px-4 py-2 font-medium">রোগী</th>
              <th className="px-4 py-2 font-medium">অবস্থা</th>
              <th className="px-4 py-2 font-medium">কেন</th>
              <th className="px-4 py-2 font-medium">লক্ষণ সূচক (১৪ দিন)</th>
              <th className="px-4 py-2 font-medium">গতি</th>
              <th className="px-4 py-2 text-right font-medium">রুটিন মানা (৭ দিন)</th>
              <th className="px-4 py-2 text-right font-medium">শেষ তথ্য</th>
            </tr>
          </thead>
          <tbody>
            {patients.map((p) => (
              <tr key={p.id} className={`border-t border-black/5 hover:bg-[#f9fafb] ${p.live ? "bg-teal-50/60" : ""}`}>
                <td className="px-4 py-3">
                  <Link href={`/bn/doctor/patients/${p.id}`} className="font-medium text-[#191919] hover:underline">{p.displayName}</Link>
                  {p.live && <span className="ml-2 inline-flex items-center gap-1 rounded-full bg-[#13B8A6] px-2 py-0.5 text-[10px] font-semibold text-white"><Radio size={10} aria-hidden /> সরাসরি · {since(p.sharedAt)}</span>}
                  {p.needsReview && <span className="ml-2 rounded-full bg-red-50 px-2 py-0.5 text-[10px] font-semibold text-[#a11d1e] ring-1 ring-red-200">দেখা দরকার</span>}
                  <div className="text-xs text-[#666666]">
                    {[p.age && `${bn(p.age)} বছর${p.sex ? `, ${SEX[p.sex] ?? p.sex}` : ""}`, CITY[p.cityId] ?? p.cityId, SKIN[p.skinTendency], p.synthetic ? "বানানো রোগী" : null].filter(Boolean).join(" · ")}
                  </div>
                </td>
                <td className="px-4 py-3"><StatusChip status={p.status} size="sm" /></td>
                <td className="max-w-[16rem] px-4 py-3 text-xs text-[#666666]">{p.reasons.map((r) => REASON[r] ?? r).join("; ") || "–"}{p.redFlags7d ? ` · বিপদের লক্ষণ ${bn(p.redFlags7d)}টি` : ""}</td>
                <td className="px-4 py-3"><Sparkline values={p.spark} /></td>
                <td className="px-4 py-3"><TrendTag trend={p.trend} /></td>
                <td className="px-4 py-3 text-right tabular-nums">{p.daysTracked ? `${bn(p.adherence7d)}%` : "–"}</td>
                <td className="px-4 py-3 text-right text-xs text-[#666666] tabular-nums">{p.lastActivity ? formatBnDate(new Date(p.lastActivity), { month: "short", year: undefined }) : "–"}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </section>
      <p className="text-xs text-[#666666]">
        লক্ষণ সূচক = জ্বালা ×১৫ + পানি হারানো ১০-এর বেশি হলে প্রতি এককে ২ + পিএইচ ৫.০-এর বেশি হলে প্রতি এককে ২০ + লালচে ভাব ১০-এর বেশি হলে প্রতি এককে ১.৫ + প্রতিটি ব্রণে ১.২। কম মানে ভালো। এটি ডেমোর হিসাব, চিকিৎসার স্কোর নয়।
      </p>
    </div>
  );
}
