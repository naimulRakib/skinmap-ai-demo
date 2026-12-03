import type { Level } from "@/core/sensor/interpret";

const LEVEL_STYLE: Record<Level, string> = {
  low: "bg-amber-light text-amber-dark",
  normal: "bg-teal-50 text-teal-700",
  elevated: "bg-coral-light text-coral-dark",
};

interface Props {
  label: string;
  value: string;
  unit?: string;
  level?: Level;
  levelLabel?: string;
  muted?: boolean;
}

export function MetricTile({ label, value, unit, level, levelLabel, muted }: Props) {
  return (
    <div className="bg-surface-100 rounded-2xl p-3 flex flex-col items-center justify-center text-center min-h-[92px]">
      <span className="text-navy-400 text-[11px] mb-1">{label}</span>
      <span className={`text-xl font-bold ${muted ? "text-navy-300" : "text-navy-900"}`}>
        {value}
        {unit && !muted ? <span className="text-xs font-medium text-navy-400 ml-0.5">{unit}</span> : null}
      </span>
      {level && levelLabel && !muted ? (
        <span className={`mt-1 rounded-chip px-2 py-0.5 text-[10px] font-medium ${LEVEL_STYLE[level]}`}>{levelLabel}</span>
      ) : null}
    </div>
  );
}
