"use client";

import { useState } from "react";
import { Play } from "lucide-react";

const ENDPOINTS: [string, string, string][] = [
  ["GET", "/api/v1/patients", "Triage-ordered patient summaries (?status=CORAL_REVIEW, ?live=true)"],
  ["GET", "/api/v1/patients/{id}", "Profile, current status, latest day, active routine"],
  ["GET", "/api/v1/patients/{id}/timeline?days=30", "Day-by-day records with the symptom index"],
  ["GET", "/api/v1/stats", "Cohort statistics"],
  ["GET", "/api/v1/patients/{id}/consultations", "Consultation history"],
  ["POST", "/api/v1/patients/{id}/consultations", "Record a consultation (routine changes are applied)"],
  ["POST", "/api/v1/patients/{id}/ai-brief", "AI decision-support brief (Claude, rule-based offline)"],
  ["GET", "/api/v1/patients/{id}/advice", "Latest consultation as the patient app shows it"],
  ["POST", "/api/v1/share", "Patient app shares a consented snapshot (numbers only)"],
  ["GET", "/api/v1/blocks", "Routine building blocks"],
  ["GET", "/api/v1/openapi.json", "OpenAPI 3.1 description"],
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
        <h1 className="text-2xl font-semibold">Doctor API</h1>
        <p className="text-sm text-[#666666]">JSON over HTTP for clinics, EHRs and research tools. Programs use an API key; people sign in to the portal.</p>
      </div>

      <section className="rounded-2xl bg-white p-5 ring-1 ring-black/10">
        <h2 className="mb-2 text-sm font-semibold">Authentication</h2>
        <p className="text-sm">Send the header <code className="rounded bg-[#f0f0f0] px-1">x-api-key</code>. Set your own key with <code>CLINIC_API_KEY</code>. In demo mode the key <code className="rounded bg-[#f0f0f0] px-1">demo-clinic-key</code> also works, for demo data only.</p>
        <pre className="mt-3 overflow-x-auto rounded-xl bg-[#111827] p-4 text-xs text-[#e5e7eb]">{`curl -H "x-api-key: $CLINIC_API_KEY" ${origin}/api/v1/stats
curl -H "x-api-key: $CLINIC_API_KEY" "${origin}/api/v1/patients?status=CORAL_REFER"
curl -H "x-api-key: $CLINIC_API_KEY" ${origin}/api/v1/patients/p-nusrat/timeline?days=14
curl -X POST -H "x-api-key: $CLINIC_API_KEY" ${origin}/api/v1/patients/p-nusrat/ai-brief`}</pre>
      </section>

      <section className="overflow-hidden rounded-2xl bg-white ring-1 ring-black/10">
        <table className="w-full text-sm">
          <thead className="bg-[#fafafa] text-left text-xs text-[#666666]"><tr><th className="px-4 py-2">Method</th><th className="px-4 py-2">Path</th><th className="px-4 py-2">Returns</th></tr></thead>
          <tbody>{ENDPOINTS.map(([m, p, d]) => (
            <tr key={m + p} className="border-t border-black/5">
              <td className="px-4 py-2"><span className={`rounded px-1.5 py-0.5 text-[11px] font-semibold ${m === "GET" ? "bg-blue-50 text-blue-800" : "bg-green-50 text-green-800"}`}>{m}</span></td>
              <td className="px-4 py-2 font-mono text-xs">{p}</td><td className="px-4 py-2 text-[#666666]">{d}</td>
            </tr>
          ))}</tbody>
        </table>
      </section>

      <section className="rounded-2xl bg-white p-5 ring-1 ring-black/10">
        <h2 className="mb-2 text-sm font-semibold">Try it</h2>
        <div className="flex flex-wrap gap-2">
          <select value={path} onChange={(e) => setPath(e.target.value)} className="rounded-lg border border-black/15 px-2 py-1.5 font-mono text-xs">{TRY.map((t) => <option key={t}>{t}</option>)}</select>
          <button onClick={run} className="inline-flex items-center gap-1 rounded-lg bg-[#13B8A6] px-3 py-1.5 text-sm font-semibold text-white"><Play size={14} /> Send</button>
        </div>
        {out && <pre className="mt-3 max-h-96 overflow-auto rounded-xl bg-[#111827] p-4 text-xs text-[#e5e7eb]">{out}</pre>}
      </section>
    </div>
  );
}
