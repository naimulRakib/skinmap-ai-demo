"use client";

import { cn } from "@/lib/utils";

interface PhoneFrameProps {
  children: React.ReactNode;
  showTalkingPoints?: boolean;
}

/**
 * Desktop phone frame — centers the app in a phone-sized frame on desktop.
 * On mobile (<640px), renders children directly with no frame.
 * On desktop/projector, shows a navy frame with optional talking points panel.
 *
 * Design principle: judges see a phone-in-frame on the projector, not a
 * stretched web app. The talking points help the presenter.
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

      {/* Talking points panel (toggle with D key or Demo Director), desktop only */}
      {showTalkingPoints && (
        <div className="hidden sm:block">
          <TalkingPointsPanel />
        </div>
      )}
    </div>
  );
}

/**
 * Side panel with presenter talking points — shown on desktop/projector only.
 * Press D or use the Demo Director to toggle.
 */
function TalkingPointsPanel() {

  const points = [
    { time: "০-২০ সে", text: "সম্মতি আগে: মুখের ছবি বিশ্লেষণে আলাদা সম্মতি, ছবি নিজের সার্ভারেই থাকে।" },
    { time: "২০-৭০ সে", text: "লাইভ স্ক্যান: ৪৭৮ বিন্দুতে মুখ চেনা, আলো/কোণ যাচাই, তারপর ব্রণ গণনা ও ত্বকের রঙ। চাইলে গ্যালারির ছবি।" },
    { time: "৭০-১১০ সে", text: "প্রোব: পিএইচ, পানি হারানো (TEWL), আর্দ্রতা, লালচে ভাব। সিমুলেটর বা ব্লুটুথ, উৎস সবসময় লেখা থাকে।" },
    { time: "১১০-১৫০ সে", text: "ফিউশন: ক্যামেরা + সেন্সর + চেক-ইন মিলিয়ে সিদ্ধান্ত। 'কেন এই সিদ্ধান্ত?' পাতায় প্রতিটি তথ্যের উৎস।" },
    { time: "১৫০-১৯০ সে", text: "সহকারী: বাংলায় ব্যাখ্যা, নিরাপত্তা ছাঁকনি পেরিয়ে। বিপদচিহ্ন লিখলে সঙ্গে সঙ্গে জরুরি পরামর্শ।" },
    { time: "১৯০-২২০ সে", text: "সততা: বলিরেখা পরীক্ষামূলক, সিমুলেটেড ডেটা চিহ্নিত, এটি চিকিৎসকের বিকল্প নয়।" },
    { time: "২২০-২৪০ সে", text: "পরের ধাপ: দক্ষিণ এশীয় ত্বকের সম্মতিভিত্তিক ডেটা ও আসল প্রোব। আপনার ত্বক বদলায়, আপনার যত্নও শিখুক।" },
  ];


  return (
    <div
      id="talking-points-panel"
      className="w-72 bg-navy-900/90 backdrop-blur-xl rounded-2xl p-5 border border-navy-700 self-center"
    >
      <h2 className="text-white font-display text-sm font-semibold mb-4 opacity-60 uppercase tracking-widest">
        Talking Points
      </h2>
      <ol className="space-y-4">
        {points.map((point, i) => (
          <li key={i} className="flex gap-3">
            <span className="text-teal-400 text-xs font-mono font-semibold mt-0.5 whitespace-nowrap">
              {point.time}
            </span>
            <p className="text-white/80 text-sm leading-relaxed">{point.text}</p>
          </li>
        ))}
      </ol>
      <p className="mt-4 pt-4 border-t border-navy-700 text-xs text-white/40 text-center">
        D কী চাপুন বা লোগো লং-প্রেস করুন
      </p>
    </div>
  );
}
