"use client";

import { useState } from "react";
import { Loader2, Sparkles, Stethoscope } from "lucide-react";
import Link from "next/link";
import { analyzeInCloud } from "@/adapters/vision/cloud";
import type { PhotoAnalysis, VisionResult } from "@/contracts";
import type { ScanPhoto } from "@/hooks/useFaceScan";
import { CLOUD_PHOTO_CONSENT } from "@/lib/constants";
import { useAgentStore } from "@/store/agent-store";
import { useDemoStore } from "@/store/demo-store";

type F = PhotoAnalysis["findings"][number];
const TYPE: Record<F["type"], string> = { acne: "ব্রণ", dark_spots: "গাঢ় দাগ", redness: "প্রদাহের ভাব", oily_shine: "তেলতেলে ভাব", dryness: "শুষ্কতা", uneven_tone: "অসমান রঙ", texture: "অমসৃণতা", dark_circles: "চোখের নিচে কালচে ভাব" };
const REGION: Record<F["region"], string> = { forehead: "কপাল", nose: "নাক", leftCheek: "বাম গাল", rightCheek: "ডান গাল", chin: "থুতনি", underEyes: "চোখের নিচে", wholeFace: "পুরো মুখ" };
const SEV: Record<F["severity"], string> = { mild: "হালকা", moderate: "মাঝারি", marked: "বেশি" };
const CONF: Record<F["confidence"], string> = { low: "কম", medium: "মাঝারি", high: "বেশি" };

export function CloudAnalysis({ photo, vision }: { photo: ScanPhoto; vision: VisionResult }) {
  const agreed = useAgentStore((s) => s.cloudPhotoConsent === CLOUD_PHOTO_CONSENT);
  const forceOffline = useDemoStore((s) => s.isForceOffline);
  const [asking, setAsking] = useState(false);
  const [busy, setBusy] = useState(false);
  const [res, setRes] = useState<PhotoAnalysis | null>(null);

  const run = async () => {
    setAsking(false);
    setBusy(true);
    setRes(await analyzeInCloud(photo.blob, vision, forceOffline));
    setBusy(false);
  };

  return (
    <section className="rounded-2xl border border-teal-200 bg-teal-50 p-4">
      <h3 className="flex items-center gap-2 text-sm font-semibold text-teal-900"><Sparkles size={16} aria-hidden /> Gemini দিয়ে বিস্তারিত বিশ্লেষণ</h3>

      {!res && !asking && (
        <button id="cloud-analyze" onClick={() => (agreed ? void run() : setAsking(true))} disabled={busy} className="mt-3 flex w-full items-center justify-center gap-2 rounded-xl bg-teal-600 text-sm font-semibold text-white disabled:opacity-70">
          {busy ? <><Loader2 size={16} className="animate-spin" /> ছবি দেখা হচ্ছে…</> : "ছবি বিশ্লেষণ করুন"}
        </button>
      )}

      {asking && (
        <div className="mt-2 text-sm leading-relaxed text-slate-700">
          <p>এর জন্য মুখের এই ছবিটি ইন্টারনেটে Google-এর (Gemini) সার্ভারে যাবে। অপব্যবহার ঠেকাতে Google সেটি কিছুদিন রাখতে পারে, নিজের সেবা উন্নত করতে ব্যবহার করে না। আমরা ছবি জমা রাখি না।</p>
          <p className="mt-1">সম্মতি না দিলেও ওপরের লোকাল ফলাফল থাকবে। গোপনীয়তা পাতা থেকে পরে সম্মতি তুলে নিতে পারবেন।</p>
          <div className="mt-3 flex gap-2">
            <button onClick={() => setAsking(false)} className="flex-1 rounded-xl bg-white text-sm text-slate-700">না</button>
            <button id="cloud-agree" onClick={() => { useAgentStore.getState().setCloudPhotoConsent(CLOUD_PHOTO_CONSENT); void run(); }} className="flex-1 rounded-xl bg-teal-600 text-sm font-semibold text-white">সম্মতি দিচ্ছি</button>
          </div>
        </div>
      )}

      {res && (
        <div className="mt-2 space-y-3 text-sm text-navy-950" data-source={res.source}>
          <p className="leading-relaxed">{res.summaryBn}</p>
          {res.findings.length > 0 && (
            <ul className="space-y-2">
              {res.findings.map((f, i) => (
                <li key={i} className="rounded-xl bg-white p-3">
                  <p className="font-semibold">{TYPE[f.type]} <span className="font-normal text-slate-600">· {REGION[f.region]} · {SEV[f.severity]}</span></p>
                  <p className="text-xs leading-relaxed text-slate-600">{f.noteBn} (নিশ্চয়তা: {CONF[f.confidence]})</p>
                </li>
              ))}
            </ul>
          )}
          {res.tipsBn.length > 0 && <ul className="list-disc space-y-1 pl-5 leading-relaxed">{res.tipsBn.map((t) => <li key={t}>{t}</li>)}</ul>}
          {res.seeDermatologist && <Link href="/bn/expert" className="flex items-center gap-2 rounded-xl bg-coral-light px-3 text-sm font-semibold text-coral-dark"><Stethoscope size={16} aria-hidden /> চর্মরোগ বিশেষজ্ঞ দেখানো ভালো</Link>}
          <p className="text-[11px] text-slate-500">{res.source === "gemini" ? "Gemini ছবি দেখে লিখেছে। এটি রোগ নির্ণয় নয়।" : res.reason === "unpaid" ? "ছবিটি বাইরে পাঠানো হয়নি: ফ্রি Gemini কী দিয়ে মুখের ছবি পাঠানো ঠিক নয়। এটি লোকাল মডেলের ফলাফল, রোগ নির্ণয় নয়।" : "Gemini পাওয়া যায়নি, তাই লোকাল মডেলের ফলাফল দেখানো হচ্ছে। এটি রোগ নির্ণয় নয়।"}</p>
        </div>
      )}
    </section>
  );
}
