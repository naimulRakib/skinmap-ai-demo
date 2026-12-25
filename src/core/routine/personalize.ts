import type { SkinState } from "@/contracts";
import type { RoutineCategory } from "./builder";

/** Bengali "why this matters for YOU today" lines, from the fused skin state. Pure; empty when nothing applies. */
export function personalReasons(category: RoutineCategory, blockId: string, skin: SkinState | null | undefined): string[] {
  if (!skin) return [];
  const out: string[] = [];
  const lvl = (m?: { level: string; confidence: number }) => (m && m.confidence >= 0.4 ? m.level : null);
  const barrier = lvl(skin.barrierStress);
  const hydration = lvl(skin.hydration);
  const oil = lvl(skin.oiliness);
  const sens = lvl(skin.sensitivity);
  const acne = lvl(skin.acneLoad);
  const env = skin.environment;

  if (category === "cleanse" && barrier === "elevated") out.push("আপনার ত্বকের pH/TEWL বেশি: মৃদু ক্লিনজার ব্যারিয়ার রক্ষা করবে, ঘষবেন না।");
  if (category === "cleanse" && oil === "elevated") out.push("তেল বেশি পাওয়া গেছে: দিনে দুবার পরিষ্কার করা জরুরি।");
  if (category === "hydrate" && hydration === "low") out.push("সেন্সরে আর্দ্রতা কম: আজ ময়েশ্চারাইজার বাদ দেবেন না।");
  if (category === "hydrate" && barrier === "elevated") out.push("ব্যারিয়ার দুর্বল: ময়েশ্চারাইজার পানি ধরে রাখতে সাহায্য করবে।");
  if (category === "treat" && acne === "elevated" && /salicylic|azelaic|niacinamide/.test(blockId)) out.push("স্ক্যানে ব্রণ বেশি দেখা গেছে: এই ধাপটি নিয়মিত করুন।");
  if (category === "treat" && (sens === "elevated" || barrier === "elevated")) out.push("ত্বক এখন সংবেদনশীল: জ্বালা করলে এই ধাপ এক দিন বাদ দিন।");
  if (category === "protect" && env?.uvIndex !== undefined && env.uvIndex >= 6) out.push(`আজ UV সূচক ${env.uvIndex.toLocaleString("bn-BD", { maximumFractionDigits: 0 })}: সানস্ক্রিন ২ ঘণ্টা পর আবার দিন।`);
  if (category === "protect" && sens === "elevated") out.push("লালচে ভাব আছে: রোদ এটি বাড়াতে পারে।");
  if (category === "hydrate" && env && env.humidityPct >= 75 && oil !== "low") out.push("আর্দ্রতা বেশি: হালকা জেল ময়েশ্চারাইজার যথেষ্ট।");
  return out.slice(0, 2);
}

/** One headline line for the routine page from the fused state. */
export function todayHeadline(skin: SkinState | null | undefined): string | null {
  if (!skin || !skin.sources.length) return null;
  const lvl = (m?: { level: string; confidence: number }) => (m && m.confidence >= 0.4 ? m.level : null);
  if (lvl(skin.barrierStress) === "elevated") return "ব্যারিয়ার চাপে আছে: আজ নতুন কিছু নয়, মৃদু রুটিন।";
  if (lvl(skin.hydration) === "low") return "আর্দ্রতা কম: আজ ময়েশ্চারাইজার বাদ দেবেন না।";
  if (lvl(skin.sensitivity) === "elevated") return "লালচে ভাব বেশি: এক্সফোলিয়েন্ট আজ এড়িয়ে চলুন।";
  if (lvl(skin.oiliness) === "elevated") return "তেল বেশি: হালকা, তেলমুক্ত পণ্য ব্যবহার করুন।";
  return "ত্বক স্বাভাবিক: রুটিন যেমন আছে চালিয়ে যান।";
}
