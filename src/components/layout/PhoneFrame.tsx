"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { cn } from "@/lib/utils";
import { useDemoStore } from "@/store/demo-store";

interface PhoneFrameProps {
  children: React.ReactNode;
  showTalkingPoints?: boolean;
}

/**
 * Desktop phone frame — centers the app in a phone-sized frame on desktop.
 * On mobile (<640px), renders children directly with no frame.
 * On desktop/projector, shows a navy frame with an optional 90-second guide.
 *
 * Design principle: judges see a phone-in-frame on the projector, not a
 * stretched web app. The guide helps the presenter.
 */
export function PhoneFrame({ children, showTalkingPoints = false }: PhoneFrameProps) {
  // Children are rendered exactly once; `sm:` classes turn the wrappers into the
  // desktop frame. (Rendering two copies would double-mount every page, e.g. open
  // two sensor WebSockets.)
  return (
    <div className="h-full sm:flex sm:min-h-screen sm:bg-navy-950 sm:items-center sm:justify-center sm:gap-8 sm:p-8">
      <div
        className={cn(
          "h-full",
          "sm:relative sm:w-[390px] sm:h-[844px] sm:rounded-[48px] sm:overflow-hidden",
          "sm:ring-8 sm:ring-navy-800 sm:flex sm:flex-col sm:bg-surface",
          "sm:shadow-[0_0_0_8px_#1e293b,0_32px_80px_0_rgba(0,0,0,0.6),0_0_80px_0_rgba(19,184,166,0.08)]"
        )}
      >
        {/* Notch (desktop frame only) */}
        <div className="hidden sm:block absolute top-0 left-1/2 -translate-x-1/2 w-28 h-7 bg-navy-950 rounded-b-2xl z-10" />
        <div className="h-full sm:h-auto sm:flex-1 sm:overflow-hidden sm:pt-7">{children}</div>
      </div>

      {/* Presenter guide (Demo Director, D key), desktop only */}
      {showTalkingPoints && (
        <div className="hidden sm:block">
          <TalkingPointsPanel />
        </div>
      )}
    </div>
  );
}

/** The route through the app. Budgets add up to 90 seconds; the 3D probe page before it takes the other 30 of the two product minutes. */
const STEPS = [
  { href: "/bn/scan", sec: 25, title: "মুখ স্ক্যান", text: "ক্যামেরার দিকে সোজা তাকান, ছবি নিজেই উঠবে। ব্রণের সংখ্যা আর ত্বকের রঙ দেখান।" },
  { href: "/bn/decision", sec: 15, title: "কেন এই সিদ্ধান্ত", text: "প্রতিটি তথ্যের উৎস দেখান। সিদ্ধান্ত নেয় লেখা নিয়ম, এআই নয়।" },
  { href: "/bn/agent", sec: 20, title: "এজেন্ট", text: "তৈরি বাক্যটিতে চাপ দিন। রিমাইন্ডার তালিকায় যোগ হয়।" },
  { href: "/bn/expert", sec: 30, title: "ডাক্তার", text: "শেয়ার করুন, তারপর নিচের বোতামে ডাক্তারের দিকটা খুলুন।" },
];
const bn = (n: number) => String(n).replace(/\d/g, (d) => "০১২৩৪৫৬৭৮৯"[+d]);
const clock = (s: number) => `${bn(Math.floor(s / 60))}:${bn(s % 60).padStart(2, "০")}`;

/** Guide beside the phone, desktop only. Opened by the front page's button, or from the Demo Director (D). */
function TalkingPointsPanel() {
  const pathname = usePathname();
  const startedAt = useDemoStore((s) => s.tourStartedAt);
  const [now, setNow] = useState<number | null>(null);
  useEffect(() => {
    if (!startedAt) return;
    const tick = () => setNow(Date.now());
    const first = setTimeout(tick, 0), id = setInterval(tick, 1000);
    return () => { clearTimeout(first); clearInterval(id); };
  }, [startedAt]);
  const elapsed = startedAt && now ? Math.max(0, Math.floor((now - startedAt) / 1000)) : null;
  const at = (i: number) => STEPS.slice(0, i).reduce((a, s) => a + s.sec, 0);

  return (
    <nav id="talking-points-panel" aria-label="৯০ সেকেন্ডের ডেমো" className="w-80 text-white">
      <div className="flex items-baseline justify-between">
        <h2 className="font-display text-xl font-semibold">৯০ সেকেন্ডের ডেমো</h2>
        {elapsed !== null && elapsed < 600 && <span role="timer" className={cn("text-xl tabular-nums", elapsed > 90 ? "text-amber" : "text-teal-300")}>{clock(elapsed)}</span>}
      </div>
      <ol className="mt-3 space-y-2">
        {STEPS.map((s, i) => (
          <li key={s.href}>
            <Link href={s.href} aria-current={pathname === s.href ? "step" : undefined}
              className={cn("block rounded-xl px-4 py-3", pathname === s.href ? "bg-teal-700" : "bg-navy-900 hover:bg-navy-800")}>
              <span className="flex justify-between font-semibold">{s.title}<span className="text-sm font-normal text-white/70">{clock(at(i))}</span></span>
              <span className="mt-0.5 block text-sm leading-relaxed text-white/80">{s.text}</span>
            </Link>
          </li>
        ))}
      </ol>
      <a href="/bn/doctor" target="_blank" rel="noopener" className="mt-2 flex items-center rounded-xl px-4 text-teal-300 underline underline-offset-4">ডাক্তারের দিক খুলুন (নতুন ট্যাব)</a>
      <Link href="/bn#business" className="mt-3 flex items-center justify-center rounded-xl bg-amber font-semibold text-navy-950">শেষ, ব্যবসার অংশে ফিরুন</Link>
    </nav>
  );
}
