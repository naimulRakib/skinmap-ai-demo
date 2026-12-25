import { AlertOctagon, AlertTriangle, CheckCircle2, HelpCircle, TrendingDown, TrendingUp, Minus } from "lucide-react";
import type { PatientSummary } from "@/contracts";

type State = PatientSummary["status"];

/** Status colours are the reserved status palette and always ship with an icon + label, never colour alone. */
export const STATUS: Record<State, { label: string; color: string; ink: string; Icon: typeof CheckCircle2; group: "good" | "warning" | "serious" | "critical" }> = {
  GREEN_KEEP: { label: "On track", color: "#0aac23", ink: "#006c10", Icon: CheckCircle2, group: "good" },
  AMBER_STABLE: { label: "Watch", color: "#fbb315", ink: "#7a5200", Icon: AlertTriangle, group: "warning" },
  AMBER_UNCERTAIN: { label: "Needs data", color: "#fbb315", ink: "#7a5200", Icon: HelpCircle, group: "warning" },
  AMBER_CONSISTENCY: { label: "Low adherence", color: "#fbb315", ink: "#7a5200", Icon: AlertTriangle, group: "warning" },
  CORAL_REVIEW: { label: "Review", color: "#f18a59", ink: "#9a3a10", Icon: AlertTriangle, group: "serious" },
  CORAL_REFER: { label: "Refer now", color: "#dc3c3d", ink: "#a11d1e", Icon: AlertOctagon, group: "critical" },
};

/** English text for the decision engine's reason keys (the patient app shows the Bengali ones). */
export const REASON_EN: Record<string, string> = {
  "decision.reasons.redFlagDetected": "Patient reported a red-flag symptom",
  "decision.reasons.highIrritation": "High or repeated irritation this week",
  "decision.reasons.insufficientData": "Not enough scans or check-ins yet",
  "decision.reasons.lowAdherence": "Routine adherence below 60%",
  "decision.reasons.stableAndImproving": "Adherent, stable or improving",
  "decision.reasons.stable": "Stable",
  "decision.reasons.barrierStress": "Probe: barrier stress (high pH or TEWL)",
  "decision.reasons.sensorRedness": "Probe/camera: elevated redness",
  "decision.reasons.skinStressCombined": "Barrier stress and redness together",
};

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
    improving: { Icon: TrendingDown, text: "Improving", cls: "text-[#006c10]" },
    worsening: { Icon: TrendingUp, text: "Worsening", cls: "text-[#a11d1e]" },
    stable: { Icon: Minus, text: "Stable", cls: "text-[#666666]" },
    unknown: { Icon: HelpCircle, text: "Too early", cls: "text-[#666666]" },
  }[trend];
  return (
    <span className={`inline-flex items-center gap-1 text-xs ${map.cls}`}>
      <map.Icon size={14} aria-hidden /> {map.text}
    </span>
  );
}
