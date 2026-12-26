"use client";

import { useState } from "react";
import { withdrawPhoto } from "@/adapters/vision/cloud";
import { formatBnDate } from "@/lib/format-bn";
import { useAgentStore } from "@/store/agent-store";

/** Privacy page: take back either photo consent. */
export function PhotoConsents() {
  const { cloudPhotoConsent, setCloudPhotoConsent, contributions, removeContribution } = useAgentStore();
  const [failed, setFailed] = useState(false);
  return (
    <div className="rounded-2xl border border-surface-200 bg-white p-5">
      <h3 className="font-semibold text-navy-950">ছবির সম্মতি</h3>
      <div className="mt-2 flex items-center justify-between gap-3 text-sm text-slate-700">
        <span>Gemini দিয়ে ছবি বিশ্লেষণ: <b>{cloudPhotoConsent ? "সম্মতি আছে" : "সম্মতি নেই"}</b></span>
        {cloudPhotoConsent && <button onClick={() => setCloudPhotoConsent(null)} className="rounded-xl bg-surface-100 px-3 text-sm">তুলে নিন</button>}
      </div>
      <p className="mt-2 text-sm text-slate-700">এআই শেখাতে দেওয়া ছবি: <b>{contributions.length.toLocaleString("bn-BD")}টি</b></p>
      {contributions.map((c) => (
        <div key={c.id} className="flex items-center justify-between text-sm text-slate-600">
          <span>{formatBnDate(new Date(c.at))}</span>
          <button onClick={async () => { const ok = await withdrawPhoto(c.id, c.token); setFailed(!ok); if (ok) removeContribution(c.id); }} className="rounded-xl px-3 text-sm font-medium text-coral-dark">ছবি মুছুন</button>
        </div>
      ))}
      {failed && <p role="alert" className="text-xs text-coral-dark">সার্ভারে পৌঁছানো যায়নি, ছবিটি এখনো মোছা হয়নি। আবার চেষ্টা করুন।</p>}
    </div>
  );
}
