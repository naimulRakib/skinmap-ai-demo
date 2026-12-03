import type { AiContext } from "@/contracts";
import type { MetricSource, SkinMetric } from "@/contracts";

/**
 * Deterministic Bengali summary of a SkinState: the offline / safety fallback when Claude is unavailable,
 * rate-limited, refused, or its output fails the gate. Must itself pass validateText() (<=500 chars,
 * >=70% Bengali script, no banned terms), so it avoids numbers and the banned phrase for "diagnosis".
 */

const SRC: Record<MetricSource, string> = {
  sensor: "সেন্সর", camera: "ক্যামেরা", fused: "একাধিক উৎস", simulated: "সিমুলেটেড", self_report: "আপনার জানানো",
};

const PHRASES: Record<string, Partial<Record<SkinMetric["level"], string>>> = {
  hydration: { low: "ত্বকের আর্দ্রতা কম", normal: "ত্বকের আর্দ্রতা স্বাভাবিক", elevated: "ত্বকের আর্দ্রতা ভালো" },
  barrierStress: { elevated: "ত্বকের সুরক্ষা স্তরে চাপের লক্ষণ আছে", normal: "ত্বকের সুরক্ষা স্তর স্থিতিশীল" },
  oiliness: { low: "তৈলাক্ততা কম", normal: "তৈলাক্ততা স্বাভাবিক", elevated: "তৈলাক্ততা বেশি" },
  sensitivity: { elevated: "লালচে ভাব তুলনামূলক বেশি" },
  pigmentation: { elevated: "কিছু দাগ বা ফুটকি দেখা যাচ্ছে" },
  acneLoad: { elevated: "ব্রণের দাগ বা ফুসকুড়ি বেশি দেখা যাচ্ছে" },
};
// most important first; the text is truncated from the end to stay under the gate's length limit
const ORDER = ["barrierStress", "sensitivity", "hydration", "oiliness", "pigmentation", "acneLoad"] as const;

const CLOSING: Record<string, string> = {
  CORAL_REFER: "দ্রুত চর্মরোগ বিশেষজ্ঞের পরামর্শ নিন।",
  CORAL_REVIEW: "চিন্তা থাকলে চর্মরোগ বিশেষজ্ঞের পরামর্শ নিন এবং রুটিন সহজ রাখুন।",
  AMBER_STABLE: "নতুন পণ্য এড়িয়ে রুটিন সহজ রাখুন।",
  AMBER_UNCERTAIN: "আরও নির্ভরযোগ্য ফলের জন্য আবার পরিমাপ বা স্ক্যান করুন।",
  AMBER_CONSISTENCY: "রুটিন নিয়মিত মেনে চলার চেষ্টা করুন।",
  GREEN_KEEP: "রুটিন চালিয়ে যান।",
};
const NOTE = "এটি শুধু সাধারণ ইঙ্গিত।";
const EMPTY = "এখনো সেন্সর বা স্ক্যানের তথ্য নেই। প্রথমে একটি পরিমাপ বা স্ক্যান করুন।";
const MAX = 480;

export function templateExplain(ctx: AiContext): string {
  const skin = ctx.skin;
  const parts: string[] = [];
  if (skin) {
    for (const key of ORDER) {
      const m = skin[key];
      const phrase = m && PHRASES[key][m.level];
      if (phrase && m) parts.push(`${phrase} (${SRC[m.source]})`);
    }
  }
  if (parts.length === 0) return EMPTY;

  const closing = ctx.decision ? CLOSING[ctx.decision.state] : undefined;
  const tail = [closing, NOTE].filter(Boolean).join(" ");
  let body = parts.join("; ") + "।";
  while (parts.length > 1 && (body + " " + tail).length > MAX) {
    parts.pop();
    body = parts.join("; ") + "।";
  }
  return `${body} ${tail}`.trim();
}

/** Deterministic reply for a chat turn when the model can't answer. */
export function templateChat(ctx: AiContext, fallback: string): string {
  const summary = templateExplain(ctx);
  return summary === EMPTY ? fallback : `${summary}`;
}
