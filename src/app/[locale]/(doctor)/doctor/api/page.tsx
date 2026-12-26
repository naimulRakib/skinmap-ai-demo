"use client";

import { useState } from "react";
import { Play } from "lucide-react";

const ENDPOINTS: [string, string, string][] = [
  ["GET", "/api/v1/patients", "রোগীর তালিকা, জরুরি আগে (?status=CORAL_REVIEW, ?live=true)"],
  ["GET", "/api/v1/patients/{id}", "পরিচয়, এখনকার অবস্থা, শেষ দিন, চলতি রুটিন"],
  ["GET", "/api/v1/patients/{id}/timeline?days=30", "লক্ষণ সূচকসহ প্রতিদিনের তথ্য"],
  ["GET", "/api/v1/stats", "সব রোগীর পরিসংখ্যান"],
  ["GET", "/api/v1/patients/{id}/consultations", "আগের পরামর্শ"],
  ["POST", "/api/v1/patients/{id}/consultations", "পরামর্শ জমা (রুটিনের পরিবর্তন কার্যকর হয়)"],
  ["POST", "/api/v1/patients/{id}/ai-brief", "এআইয়ের সারাংশ (Gemini, না থাকলে নিয়মভিত্তিক)"],
  ["GET", "/api/v1/patients/{id}/advice", "রোগীর অ্যাপে দেখানো শেষ পরামর্শ"],
  ["POST", "/api/v1/share", "সম্মতি নিয়ে রোগীর অ্যাপ তথ্য পাঠায় (শুধু সংখ্যা)"],
  ["GET", "/api/v1/blocks", "রুটিনের সব উপাদান"],
  ["GET", "/api/v1/openapi.json", "OpenAPI ৩.১ বিবরণ"],
];

const TRY = ["/api/v1/stats", "/api/v1/patients?status=CORAL_REVIEW", "/api/v1/patients/p-nusrat/timeline?days=7", "/api/v1/openapi.json"];

export default function ApiPage() {
  const [out, setOut] = useState<string>("");
  const [path, setPath] = useState(TRY[0]);
  const origin = typeof window === "undefined" ? "http://localhost:3000" : window.location.origin;
  const run = async () => {
    const res = await fetch(path, { cache: "no-store" });
    setOut(`HTTP ${res.status}\n${JSON.stringify(await res.json(), null, 2).slice(0, 6000)}`);
  };
  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-semibold">ডাক্তারের এপিআই</h1>
        <p className="text-sm text-[#666666]">ক্লিনিকের সফটওয়্যার আর গবেষণার কাজে সরাসরি তথ্য নেওয়ার পথ। প্রোগ্রাম চাবি দিয়ে ঢোকে, মানুষ পোর্টালে লগইন করেন।</p>
      </div>

      <section className="rounded-2xl bg-white p-5 ring-1 ring-black/10">
        <h2 className="mb-2 text-sm font-semibold">চাবি</h2>
        <p className="text-sm">প্রতিটি অনুরোধে <code className="rounded bg-[#f0f0f0] px-1">x-api-key</code> হেডারে চাবি পাঠান। নিজের চাবি বসান <code>CLINIC_API_KEY</code>-তে। ডেমোতে <code className="rounded bg-[#f0f0f0] px-1">demo-clinic-key</code> চাবিও চলে, শুধু ডেমোর তথ্যের জন্য।</p>
        <pre className="mt-3 overflow-x-auto rounded-xl bg-[#111827] p-4 text-xs text-[#e5e7eb]">{`curl -H "x-api-key: $CLINIC_API_KEY" ${origin}/api/v1/stats
curl -H "x-api-key: $CLINIC_API_KEY" "${origin}/api/v1/patients?status=CORAL_REFER"
curl -H "x-api-key: $CLINIC_API_KEY" ${origin}/api/v1/patients/p-nusrat/timeline?days=14
curl -X POST -H "x-api-key: $CLINIC_API_KEY" ${origin}/api/v1/patients/p-nusrat/ai-brief`}</pre>
      </section>

      <section className="overflow-hidden rounded-2xl bg-white ring-1 ring-black/10">
        <table className="w-full text-sm">
          <thead className="bg-[#fafafa] text-left text-xs text-[#666666]"><tr><th className="px-4 py-2">ধরন</th><th className="px-4 py-2">ঠিকানা</th><th className="px-4 py-2">কী দেয়</th></tr></thead>
          <tbody>{ENDPOINTS.map(([m, p, d]) => (
            <tr key={m + p} className="border-t border-black/5">
              <td className="px-4 py-2"><span className={`rounded px-1.5 py-0.5 text-[11px] font-semibold ${m === "GET" ? "bg-blue-50 text-blue-800" : "bg-green-50 text-green-800"}`}>{m}</span></td>
              <td className="px-4 py-2 font-mono text-xs">{p}</td><td className="px-4 py-2 text-[#666666]">{d}</td>
            </tr>
          ))}</tbody>
        </table>
      </section>

      <section className="rounded-2xl bg-white p-5 ring-1 ring-black/10">
        <h2 className="mb-2 text-sm font-semibold">চালিয়ে দেখুন</h2>
        <div className="flex flex-wrap gap-2">
          <select value={path} onChange={(e) => setPath(e.target.value)} className="rounded-lg border border-black/15 px-2 py-1.5 font-mono text-xs">{TRY.map((t) => <option key={t}>{t}</option>)}</select>
          <button onClick={run} className="inline-flex items-center gap-1 rounded-lg bg-[#13B8A6] px-3 py-1.5 text-sm font-semibold text-white"><Play size={14} /> পাঠান</button>
        </div>
        {out && <pre className="mt-3 max-h-96 overflow-auto rounded-xl bg-[#111827] p-4 text-xs text-[#e5e7eb]">{out}</pre>}
      </section>
    </div>
  );
}
