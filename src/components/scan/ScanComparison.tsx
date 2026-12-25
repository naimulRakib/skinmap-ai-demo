import type { VisionResult } from "@/contracts";
import { bnTime, minutesOf } from "@/core/agent/time";
import { formatBnDate } from "@/lib/format-bn";

const mean = (r: VisionResult, k: "rednessIdx" | "shineIdx" | "textureIdx") => (r.regions.length ? r.regions.reduce((a, x) => a + x[k], 0) / r.regions.length : null);
const METRICS: { label: string; digits: number; of: (r: VisionResult) => number | null }[] = [
  { label: "ব্রণের সংখ্যা", digits: 0, of: (r) => r.faceAcne?.count ?? null },
  { label: "লালচে ভাব", digits: 1, of: (r) => mean(r, "rednessIdx") },
  { label: "তেলতেলে ভাব", digits: 2, of: (r) => mean(r, "shineIdx") },
  { label: "অমসৃণতা", digits: 1, of: (r) => mean(r, "textureIdx") },
];
const bn = (n: number | null, digits: number) => (n === null ? "–" : n.toLocaleString("bn-BD", { minimumFractionDigits: digits, maximumFractionDigits: digits }));

/** The user's own scans: latest next to the one before. Numbers only, because the app never keeps the photo. */
export function ScanComparison({ scans }: { scans: VisionResult[] }) {
  const [now, before] = scans;
  const cached = [now, before].some((s) => s?.mode === "cached");
  const poor = [now, before].some((s) => s && !s.quality.ok);
  const when = (s: VisionResult) => { const d = new Date(s.ts); return <>{formatBnDate(d, { year: undefined })}<br />{bnTime(minutesOf(d))}</>; };
  return (
    <div className="p-6 pb-24">
      <header className="mb-6">
        <h1 className="mb-2 font-display text-2xl font-bold text-navy-950">অগ্রগতি</h1>
        <p className="text-sm text-slate-600">{before ? "আপনার শেষ দুটি স্ক্যানের তুলনা।" : "আরেকটি স্ক্যান করলে এখানে তুলনা দেখা যাবে।"} মোট স্ক্যান: {scans.length.toLocaleString("bn-BD")}টি।</p>
      </header>
      <table className="w-full overflow-hidden rounded-2xl border border-surface-200 bg-white text-sm">
        <thead className="text-xs text-slate-600">
          <tr><td className="p-3" />{before && <th className="p-3 font-medium">{when(before)}</th>}<th className="p-3 font-medium text-teal-700">{when(now)}</th></tr>
        </thead>
        <tbody>
          {METRICS.map((m) => (
            <tr key={m.label} className="border-t border-surface-200">
              <th scope="row" className="p-3 text-left font-medium text-navy-950">{m.label}</th>
              {before && <td className="p-3 text-center text-slate-600">{bn(m.of(before), m.digits)}</td>}
              <td className="p-3 text-center font-semibold text-navy-950">{bn(m.of(now), m.digits)}</td>
            </tr>
          ))}
        </tbody>
      </table>
      <p className="mt-3 text-xs text-slate-600">সংখ্যা কম মানে সেই লক্ষণ কম। আলো বা দূরত্ব বদলালেও সংখ্যা বদলাতে পারে, তাই একই আলোতে স্ক্যান করুন।</p>
      {poor && <p className="mt-2 text-xs text-coral-700">একটি স্ক্যানের ছবির মান কম ছিল, তাই তুলনাটি নির্ভরযোগ্য নাও হতে পারে।</p>}
      {cached && <p className="mt-2 text-xs text-coral-700">এর মধ্যে সংরক্ষিত ডেমো ফলাফল আছে, সেটি আপনার ত্বকের মাপ নয়।</p>}
      <p className="mt-2 text-xs text-slate-600">আপনার ছবি সংরক্ষণ করা হয় না, শুধু সংখ্যা এই ডিভাইসে থাকে।</p>
    </div>
  );
}
