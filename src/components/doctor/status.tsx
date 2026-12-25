import { AlertOctagon, AlertTriangle, CheckCircle2, HelpCircle, TrendingDown, TrendingUp, Minus } from "lucide-react";
import type { PatientSummary } from "@/contracts";

type State = PatientSummary["status"];

/** Status colours are the reserved status palette and always ship with an icon + label, never colour alone. */
export const STATUS: Record<State, { label: string; color: string; ink: string; Icon: typeof CheckCircle2; group: "good" | "warning" | "serious" | "critical" }> = {
  GREEN_KEEP: { label: "ঠিক আছে", color: "#0aac23", ink: "#006c10", Icon: CheckCircle2, group: "good" },
  AMBER_STABLE: { label: "নজরে রাখুন", color: "#fbb315", ink: "#7a5200", Icon: AlertTriangle, group: "warning" },
  AMBER_UNCERTAIN: { label: "তথ্য কম", color: "#fbb315", ink: "#7a5200", Icon: HelpCircle, group: "warning" },
  AMBER_CONSISTENCY: { label: "রুটিন বাদ পড়ছে", color: "#fbb315", ink: "#7a5200", Icon: AlertTriangle, group: "warning" },
  CORAL_REVIEW: { label: "দেখা দরকার", color: "#f18a59", ink: "#9a3a10", Icon: AlertTriangle, group: "serious" },
  CORAL_REFER: { label: "এখনই দেখুন", color: "#dc3c3d", ink: "#a11d1e", Icon: AlertOctagon, group: "critical" },
};

/** What the decision engine's reason keys mean, in a doctor's words (the patient app has gentler ones). */
export const REASON: Record<string, string> = {
  "decision.reasons.redFlagDetected": "রোগী বিপদের লক্ষণ জানিয়েছেন",
  "decision.reasons.highIrritation": "এ সপ্তাহে জ্বালা বেশি বা বারবার",
  "decision.reasons.insufficientData": "স্ক্যান বা চেক-ইন এখনো কম",
  "decision.reasons.lowAdherence": "রুটিন মানা ৬০%-এর কম",
  "decision.reasons.stableAndImproving": "রুটিন মানছেন, স্থির বা ভালো হচ্ছে",
  "decision.reasons.stable": "স্থির",
  "decision.reasons.barrierStress": "প্রোব: ত্বকের বাধা দুর্বল (পিএইচ বা পানি হারানো বেশি)",
  "decision.reasons.sensorRedness": "প্রোব/ক্যামেরা: লালচে ভাব বেশি",
  "decision.reasons.skinStressCombined": "দুর্বল বাধা ও লালচে ভাব একসঙ্গে",
};

export const CITY: Record<string, string> = { dhaka: "ঢাকা", chittagong: "চট্টগ্রাম", sylhet: "সিলেট", rajshahi: "রাজশাহী", khulna: "খুলনা", barishal: "বরিশাল" };
export const SEX: Record<string, string> = { F: "নারী", M: "পুরুষ" };
export const SKIN: Record<string, string> = { oily: "তৈলাক্ত ত্বক", dry: "শুষ্ক ত্বক", combination: "মিশ্র ত্বক", normal: "স্বাভাবিক ত্বক", unknown: "ত্বকের ধরন জানা নেই" };
export const PERIOD = { morning: "সকাল", evening: "রাত" };
export const ACTION = { add: "যোগ করুন", pause: "বন্ধ রাখুন", remove: "বাদ দিন" };
export const RED_FLAG: Record<string, string> = { swelling: "ফোলা", breathing: "শ্বাস নিতে কষ্ট", bleeding: "রক্তপাত", rapidChange: "দ্রুত পরিবর্তন", severePain: "তীব্র ব্যথা" };

export function StatusChip({ status, size = "md" }: { status: State; size?: "sm" | "md" }) {
  const s = STATUS[status];
  return (
    <span
      className={`inline-flex items-center gap-1 rounded-full font-medium whitespace-nowrap ${size === "sm" ? "px-2 py-0.5 text-[11px]" : "px-2.5 py-1 text-xs"}`}
      style={{ background: `${s.color}22`, color: s.ink, boxShadow: `inset 0 0 0 1px ${s.color}66` }}
    >
      <s.Icon size={size === "sm" ? 12 : 14} aria-hidden /> {s.label}
    </span>
  );
}

export function TrendTag({ trend }: { trend: PatientSummary["trend"] }) {
  const map = {
    improving: { Icon: TrendingDown, text: "ভালো হচ্ছে", cls: "text-[#006c10]" },
    worsening: { Icon: TrendingUp, text: "খারাপ হচ্ছে", cls: "text-[#a11d1e]" },
    stable: { Icon: Minus, text: "স্থির", cls: "text-[#666666]" },
    unknown: { Icon: HelpCircle, text: "বলার সময় হয়নি", cls: "text-[#666666]" },
  }[trend];
  return (
    <span className={`inline-flex items-center gap-1 text-xs ${map.cls}`}>
      <map.Icon size={14} aria-hidden /> {map.text}
    </span>
  );
}
