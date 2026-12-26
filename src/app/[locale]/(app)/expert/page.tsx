"use client";

import { useCallback, useEffect, useState } from "react";
import { Stethoscope, ShieldCheck, Send, Loader2, CheckCircle2, Clock, X, Plus, Minus, Pause } from "lucide-react";
import Link from "next/link";
import { useSession } from "@/store/session-store";
import { useAppStore } from "@/store/app-store";
import { useSensorStore } from "@/store/sensor-store";
import { useVisionStore } from "@/store/vision-store";
import { useClinicStore } from "@/store/clinic-store";
import { repository } from "@/adapters/store/repository";
import { stopSharing } from "@/lib/clear-local";
import { buildSharePayload } from "@/lib/share-payload";
import { applyDoctorChanges } from "@/core/routine/doctor";

const bn = (n: number) => n.toLocaleString("bn-BD");

type Change = { action: "add" | "remove" | "pause"; blockId: string; period: "morning" | "evening"; note?: string; nameBn: string };
type Advice = {
  views?: { viewer: string; at: number }[];
  consultation: null | {
    id: string; doctor: string; createdAt: string; assessment: string; plan: string;
    messageToPatient?: string; routineChanges: Change[]; followUpDays: number; acceptedAt: string | null;
  };
};

const ACTION = {
  add: { Icon: Plus, label: "যোগ করুন", cls: "text-teal-700 bg-teal-50" },
  remove: { Icon: Minus, label: "বাদ দিন", cls: "text-red-700 bg-red-50" },
  pause: { Icon: Pause, label: "সাময়িক বন্ধ", cls: "text-amber-800 bg-amber-50" },
};

export default function ExpertPage() {
  const { profile, consent, setConsent } = useAppStore();
  const measurements = useSensorStore((s) => s.measurements);
  const scans = useVisionStore((s) => s.results);
  const clinicState = useClinicStore();
  const me = useSession((s) => s.me);
  const [sheet, setSheet] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [advice, setAdvice] = useState<Advice | null>(null);
  const [facts, setFacts] = useState({ checkIns: 0, adherence: 0, scans14: 0 });

  useEffect(() => {
    let alive = true;
    (async () => {
      const [checkIns, plan, scanCount] = await Promise.all([
        repository.getRecentCheckIns(14), repository.getRoutinePlan(),
        repository.getScanCountSince(new Date(Date.now() - 14 * 86_400_000)),
      ]);
      const steps = plan ? plan.morningSteps.length + plan.eveningSteps.length : 0;
      const done = checkIns.reduce((n, c) => n + c.completedStepIds.length, 0);
      const adherence = steps && checkIns.length ? Math.round((100 * done) / (steps * checkIns.length)) : 0;
      if (alive) setFacts({ checkIns: checkIns.length, adherence: Math.min(100, adherence), scans14: scanCount + scans.length });
    })();
    return () => { alive = false; };
  }, [scans.length]);

  const patientId = clinicState.patientId;
  const loadAdvice = useCallback(async () => {
    if (!patientId) return;
    try {
      const r = await fetch(`/api/v1/patients/${patientId}/advice`, { cache: "no-store" });
      if (r.ok) setAdvice(await r.json());
    } catch { /* offline: keep last */ }
  }, [patientId]);

  useEffect(() => {
    if (!patientId) return;
    const first = setTimeout(loadAdvice, 0);
    const t = setInterval(loadAdvice, 5000);
    return () => { clearTimeout(first); clearInterval(t); };
  }, [patientId, loadAdvice]);

  const share = async () => {
    if (!profile) return;
    setBusy(true); setError(null);
    try {
      const [checkIns, plan] = await Promise.all([repository.getRecentCheckIns(90), repository.getRoutinePlan()]);
      if (!plan) throw new Error("no routine");
      const shareId = clinicState.shareId ?? `${profile.id}-${crypto.randomUUID().slice(0, 8)}`.slice(0, 64).padEnd(8, "x");
      const body = buildSharePayload({ shareId, profile, routine: plan, checkIns, measurements, scans });
      const r = await fetch("/api/v1/share", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(body) });
      if (!r.ok) throw new Error(`HTTP ${r.status}`);
      const { patientId: pid } = await r.json();
      clinicState.setShared(shareId, pid);
      if (consent) setConsent({ ...consent, expertShare: true, updatedAt: new Date() });
      setSheet(false);
    } catch (e) {
      setError(`শেয়ার করা যায়নি (${(e as Error).message})`);
    } finally {
      setBusy(false);
    }
  };

  const unshare = async () => {
    setBusy(true); setError(null);
    if (await stopSharing()) {
      setAdvice(null);
      if (consent) setConsent({ ...consent, expertShare: false, updatedAt: new Date() });
    } else setError("ক্লিনিকের কপি মোছা যায়নি, শেয়ার এখনো চালু আছে। আবার চেষ্টা করুন।");
    setBusy(false);
  };

  const c = advice?.consultation ?? null;
  const accepted = !!c && (c.acceptedAt !== null || clinicState.acceptedIds.includes(c.id));

  const accept = async () => {
    if (!c || !patientId) return;
    setBusy(true);
    try {
      const plan = await repository.getRoutinePlan();
      if (plan && c.routineChanges.length) await repository.saveRoutinePlan(applyDoctorChanges(plan, c.routineChanges));
      await fetch(`/api/v1/consultations/${c.id}/accept`, { method: "POST" });
      clinicState.accept(c.id, c.routineChanges.map(({ action, blockId, period }) => ({ action, blockId, period })));
      await loadAdvice();
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="p-6 pb-28">
      <header className="mb-6">
        <h1 className="font-display text-2xl font-bold text-navy-900 mb-1">ডাক্তারের পরামর্শ</h1>
        <p className="text-sm text-navy-500">আপনার ত্বকের দৈনিক তথ্য চর্মরোগ বিশেষজ্ঞের সাথে শেয়ার করুন, পরামর্শ এখানেই পাবেন।</p>
      </header>

      {!patientId ? (
        <div className="bg-gradient-to-br from-teal-500 to-teal-700 rounded-3xl p-6 text-white shadow-teal mb-6">
          <Stethoscope size={28} className="mb-3" aria-hidden />
          <h2 className="text-xl font-bold mb-2">ডাক্তারের সাথে শেয়ার করুন</h2>
          <p className="text-teal-100 text-sm mb-5 leading-relaxed">ডাক্তার আপনার প্রতিদিনের অগ্রগতি দেখবেন এবং রুটিনে পরিবর্তনের পরামর্শ দেবেন। ছবি কখনো পাঠানো হয় না।</p>
          {profile && !profile.isSynthetic && me?.user?.role !== "user" ? <Link href="/bn/login" className="flex w-full items-center justify-center rounded-xl bg-white font-semibold text-teal-700">শেয়ার করতে আগে প্রবেশ করুন</Link> : <button onClick={() => setSheet(true)} disabled={!profile} className="w-full bg-white text-teal-700 py-3 rounded-xl font-semibold flex items-center justify-center gap-2 disabled:opacity-60">
            <Send size={18} aria-hidden /> শেয়ার করুন
          </button>}
        </div>
      ) : (
        <div className="mb-6 rounded-2xl bg-white p-4 shadow-card border border-surface-200">
          <div className="flex items-center gap-2 text-sm font-medium text-navy-900">
            {c ? <CheckCircle2 size={18} className="text-teal-600" aria-hidden /> : <Clock size={18} className="text-amber-600" aria-hidden />}
            {c ? "ডাক্তার আপনার তথ্য দেখেছেন" : "শেয়ার হয়েছে · ডাক্তারের পর্যালোচনার অপেক্ষায়"}
          </div>
          <div className="mt-3 flex gap-2">
            <button onClick={share} disabled={busy} className="flex-1 rounded-xl bg-surface-100 py-2 text-xs font-medium text-navy-700 disabled:opacity-60">
              {busy ? "পাঠানো হচ্ছে…" : "নতুন তথ্য আবার পাঠান"}
            </button>
            <button onClick={unshare} disabled={busy} className="rounded-xl px-3 py-2 text-xs text-navy-500">শেয়ার বন্ধ</button>
          </div>
          <details id="record-views" className="mt-2 text-sm text-slate-700">
            <summary className="cursor-pointer py-2 font-medium">কে দেখেছেন ({bn(advice?.views?.length ?? 0)})</summary>
            {advice?.views?.length ? <ul className="space-y-1 pb-1">{advice.views.map((v) => <li key={`${v.viewer}${v.at}`} className="flex justify-between gap-3"><span>{v.viewer}</span><span className="text-slate-600">{new Date(v.at).toLocaleString("bn-BD", { day: "numeric", month: "long", hour: "numeric", minute: "2-digit" })}</span></li>)}</ul> : <p className="pb-1">এখনো কেউ আপনার রেকর্ড খোলেননি।</p>}
          </details>
        </div>
      )}
      {error && <p className="mb-4 rounded-xl bg-red-50 p-3 text-sm text-red-700">{error}</p>}

      {c && (
        <section className="mb-6 rounded-3xl bg-white p-5 shadow-card border-2 border-teal-200">
          <div className="mb-3 flex items-center gap-2">
            <Stethoscope size={20} className="text-teal-600" aria-hidden />
            <div>
              <h2 className="font-semibold text-navy-900">ডাক্তারের পরামর্শ</h2>
              <p className="text-xs text-navy-400">{c.doctor} · {new Date(c.createdAt).toLocaleDateString("bn-BD")}</p>
            </div>
          </div>
          {c.messageToPatient && <p className="mb-3 rounded-xl bg-teal-50 p-3 text-sm text-navy-800 leading-relaxed">{c.messageToPatient}</p>}
          <dl className="space-y-2 text-sm">
            <div><dt className="text-xs text-navy-400">মূল্যায়ন</dt><dd className="text-navy-800">{c.assessment}</dd></div>
            <div><dt className="text-xs text-navy-400">পরিকল্পনা</dt><dd className="text-navy-800">{c.plan}</dd></div>
            <div><dt className="text-xs text-navy-400">পরবর্তী ফলো-আপ</dt><dd className="text-navy-800">{bn(c.followUpDays)} দিন পর</dd></div>
          </dl>
          {c.routineChanges.length > 0 && (
            <div className="mt-4">
              <p className="mb-2 text-xs font-medium text-navy-500">রুটিনে পরিবর্তন</p>
              <ul className="space-y-2">
                {c.routineChanges.map((ch, i) => {
                  const a = ACTION[ch.action];
                  return (
                    <li key={i} className="flex items-center gap-2 text-sm">
                      <span className={`inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-xs font-medium ${a.cls}`}><a.Icon size={12} aria-hidden />{a.label}</span>
                      <span className="text-navy-800">{ch.nameBn}</span>
                      <span className="text-xs text-navy-400">({ch.period === "morning" ? "সকাল" : "রাত"})</span>
                    </li>
                  );
                })}
              </ul>
              {accepted ? (
                <p className="mt-4 flex items-center gap-2 rounded-xl bg-teal-50 p-3 text-sm font-medium text-teal-800"><CheckCircle2 size={16} aria-hidden /> রুটিনে যোগ হয়েছে। রুটিন পাতায় দেখুন।</p>
              ) : (
                <button onClick={accept} disabled={busy} className="mt-4 w-full rounded-xl bg-teal-600 py-3 font-semibold text-white disabled:opacity-60">
                  {busy ? <Loader2 size={18} className="mx-auto animate-spin" aria-hidden /> : "পরিবর্তন গ্রহণ করুন"}
                </button>
              )}
            </div>
          )}
          <p className="mt-4 text-[11px] text-navy-400">ডেমো: এটি সিন্থেটিক ক্লিনিক, প্রকৃত চিকিৎসা পরামর্শ নয়।</p>
        </section>
      )}

      <h3 className="font-semibold text-navy-900 mb-3">যা শেয়ার হবে</h3>
      <div className="bg-white rounded-2xl shadow-card p-5 border border-surface-200">
        <div className="flex items-start gap-3 mb-4 pb-4 border-b border-surface-100">
          <ShieldCheck size={20} className="text-teal-500 shrink-0 mt-0.5" aria-hidden />
          <p className="text-sm text-navy-600">শুধু সংখ্যা শেয়ার হয়, মুখের ছবি কখনো নয়। শেয়ার বন্ধ করলে ক্লিনিকের কপিও মুছে যায়।</p>
        </div>
        <dl className="grid grid-cols-2 gap-4 text-sm">
          <div><dt className="text-xs text-navy-400 mb-1">সমস্যা</dt><dd className="font-medium text-navy-900">{profile?.mainConcern || "অজানা"}</dd></div>
          <div><dt className="text-xs text-navy-400 mb-1">চেক-ইন (১৪ দিন)</dt><dd className="font-medium text-navy-900">{bn(facts.checkIns)}টি</dd></div>
          <div><dt className="text-xs text-navy-400 mb-1">স্ক্যান (১৪ দিন)</dt><dd className="font-medium text-navy-900">{bn(facts.scans14)}টি</dd></div>
          <div><dt className="text-xs text-navy-400 mb-1">রুটিন মানার হার</dt><dd className="font-medium text-navy-900">{bn(facts.adherence)}%</dd></div>
          <div className="col-span-2"><dt className="text-xs text-navy-400 mb-1">সেন্সর পরিমাপ</dt><dd className="font-medium text-navy-900">{bn(measurements.length)}টি (pH, আর্দ্রতা, TEWL, লালচে ভাব, তেল)</dd></div>
        </dl>
      </div>

      {sheet && (
        <div className="fixed inset-0 z-[60] flex items-end bg-black/40 sm:absolute" role="dialog" aria-modal="true" aria-label="শেয়ারের সম্মতি">
          <div className="w-full rounded-t-3xl bg-white p-6 pb-8">
            <div className="mb-3 flex items-center justify-between">
              <h2 className="text-lg font-bold text-navy-900">সম্মতি দিন</h2>
              <button onClick={() => setSheet(false)} aria-label="বন্ধ করুন"><X size={20} /></button>
            </div>
            <p className="mb-3 text-sm text-navy-600">ডাক্তারের কাছে যাবে:</p>
            <ul className="mb-5 list-disc space-y-1 pl-5 text-sm text-navy-800">
              <li>নাম, ত্বকের ধরন, মূল সমস্যা, শহর</li>
              <li>বর্তমান রুটিন ও প্রতিদিনের চেক-ইন (জ্বালা, সতর্ক লক্ষণ, নোট)</li>
              <li>সেন্সরের সংখ্যা: pH, আর্দ্রতা, TEWL, লালচে ভাব, তেল</li>
              <li>স্ক্যানের সংখ্যা: ব্রণ গণনা, লালচে সূচক (ছবি নয়)</li>
            </ul>
            <button onClick={share} disabled={busy} className="w-full rounded-xl bg-teal-600 py-3 font-semibold text-white disabled:opacity-60 flex items-center justify-center gap-2">
              {busy ? <Loader2 size={18} className="animate-spin" aria-hidden /> : <ShieldCheck size={18} aria-hidden />} সম্মতি দিয়ে শেয়ার করুন
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
