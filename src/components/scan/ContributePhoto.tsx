"use client";

import { useState } from "react";
import { HeartHandshake } from "lucide-react";
import { contributePhoto, suggestionsFrom } from "@/adapters/vision/cloud";
import { DIVISIONS, type ContributionMeta, type VisionResult } from "@/contracts";
import { DIVISION_BN } from "@/content/bn/divisions";
import type { ScanPhoto } from "@/hooks/useFaceScan";
import { useAgentStore } from "@/store/agent-store";

const AGES: [ContributionMeta["ageBand"], string][] = [["18-24", "১৮-২৪"], ["25-34", "২৫-৩৪"], ["35-44", "৩৫-৪৪"], ["45+", "৪৫+"]];

/** Optional, separate consent: give this photo to the expert-labelled Bangladeshi training set. */
export function ContributePhoto({ photo, vision }: { photo: ScanPhoto; vision: VisionResult }) {
  const [open, setOpen] = useState(false);
  const [adult, setAdult] = useState(false);
  const [agreed, setAgreed] = useState(false);
  const [division, setDivision] = useState<ContributionMeta["division"]>("dhaka");
  const [ageBand, setAgeBand] = useState<ContributionMeta["ageBand"]>("18-24");
  const [state, setState] = useState<"idle" | "busy" | "done" | "error">("idle");

  const send = async () => {
    if (!adult || !agreed) return;
    setState("busy");
    const s = useAgentStore.getState();
    const contributorId = s.contributorId ?? crypto.randomUUID();
    s.setContributorId(contributorId);
    const r = await contributePhoto(photo.blob, { isAdult: true, agreed: true, contributorId, division, ageBand, faceHeight: Math.min(1, Math.max(0.1, photo.faceHeight)), aiLesions: suggestionsFrom(vision) });
    if (r) s.addContribution({ id: r.id, token: r.withdrawToken, at: new Date().toISOString() });
    setState(r ? "done" : "error");
  };

  if (state === "done") return <p role="status" className="rounded-2xl bg-surface-100 p-4 text-sm leading-relaxed text-navy-950">ধন্যবাদ! চিকিৎসকেরা ছবিটি লেবেল করবেন। গোপনীয়তা পাতা থেকে যেকোনো সময় ছবিটি মুছতে পারবেন।</p>;

  return (
    <section className="rounded-2xl border border-surface-200 p-4">
      <button id="contribute-open" onClick={() => setOpen((o) => !o)} aria-expanded={open} className="flex w-full items-center gap-3 text-left">
        <HeartHandshake className="shrink-0 text-teal-600" size={20} aria-hidden />
        <span className="text-sm"><b className="block text-navy-950">বাংলাদেশের ত্বকের এআই শেখাতে সাহায্য করুন</b><span className="text-slate-600">ঐচ্ছিক। ছবিটি বিশেষজ্ঞের লেবেলের জন্য দিন।</span></span>
      </button>
      {open && (
        <div className="mt-3 space-y-3 text-sm text-slate-700">
          <p className="leading-relaxed">ছবিটি এই অ্যাপের সার্ভারে জমা থাকবে। অনুমোদিত বিশেষজ্ঞরা আপনার মুখ দেখতে পাবেন, নাম নয়। ছবিটি দিয়ে এআই মডেল শেখানো হবে। ছবি মুছলে পরের ট্রেনিংয়ে আর থাকবে না, তবে আগে শেখানো মডেল থেকে তা ফিরিয়ে নেওয়া যায় না।</p>
          <div className="grid grid-cols-2 gap-2">
            <label className="text-xs text-slate-500">বিভাগ
              <select value={division} onChange={(e) => setDivision(e.target.value as typeof division)} className="mt-1 block min-h-12 w-full rounded-xl border border-surface-200 bg-white px-2 text-sm text-navy-950">{DIVISIONS.map((d) => <option key={d} value={d}>{DIVISION_BN[d]}</option>)}</select>
            </label>
            <label className="text-xs text-slate-500">বয়স
              <select value={ageBand} onChange={(e) => setAgeBand(e.target.value as typeof ageBand)} className="mt-1 block min-h-12 w-full rounded-xl border border-surface-200 bg-white px-2 text-sm text-navy-950">{AGES.map(([v, l]) => <option key={v} value={v}>{l}</option>)}</select>
            </label>
          </div>
          <label className="flex min-h-10 items-center gap-3"><input id="contribute-adult" type="checkbox" checked={adult} onChange={(e) => setAdult(e.target.checked)} className="h-5 w-5 shrink-0 accent-teal-600" /> আমার বয়স ১৮ বা তার বেশি, এবং এটি আমার নিজের ছবি</label>
          <label className="flex min-h-10 items-center gap-3"><input id="contribute-agree" type="checkbox" checked={agreed} onChange={(e) => setAgreed(e.target.checked)} className="h-5 w-5 shrink-0 accent-teal-600" /> এআই শেখাতে ছবিটি ব্যবহারে সম্মতি দিচ্ছি</label>
          <button id="contribute-send" onClick={() => void send()} disabled={!adult || !agreed || state === "busy"} className="w-full rounded-xl bg-navy-950 font-semibold text-white disabled:opacity-40">{state === "busy" ? "পাঠানো হচ্ছে…" : "ছবি দিন"}</button>
          {state === "error" && <p role="alert" className="text-xs text-coral-dark">পাঠানো যায়নি। কিছুক্ষণ পর আবার চেষ্টা করুন।</p>}
        </div>
      )}
    </section>
  );
}
