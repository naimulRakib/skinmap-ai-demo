"use client";

import { useTranslations } from "next-intl";
import { Info } from "lucide-react";
import type { VisionResult } from "@/contracts";
import { REGION_NAMES } from "@/core/scan/regions";
import { formatBnNumber, formatBnPercent } from "@/lib/format-bn";

const n = (v: number, d = 1) => formatBnNumber(v, { maximumFractionDigits: d, minimumFractionDigits: d });

const HINT_KEY = {
  no_face: "noFace", too_far: "tooFar", too_dark: "lowLight", too_bright: "tooBright", blurry: "blurry", off_angle: "offAngle",
} as const;

export function ScanResults({ result }: { result: VisionResult }) {
  const t = useTranslations("scan");
  const byName = new Map(result.regions.map((r) => [r.name, r]));

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between">
        <h2 className="font-display text-lg font-bold text-navy-900">{t("result")}</h2>
        <span
          className={`rounded-chip px-3 py-1 text-xs font-medium ${
            result.mode === "live" ? "bg-teal-50 text-teal-700" : "bg-amber-light text-amber-dark"
          }`}
        >
          {result.mode === "live" ? t("liveBadge") : t("cachedBadge")}
        </span>
      </div>

      {!result.quality.ok && (
        <div className="rounded-2xl bg-amber-light p-3 text-xs text-amber-dark">
          <p className="font-semibold mb-1">{t("retakeAdvice")}</p>
          <ul className="list-disc pl-4">
            {result.quality.reasons.map((r) => (
              <li key={r}>{t(`hints.${HINT_KEY[r]}`)}</li>
            ))}
          </ul>
        </div>
      )}

      <div className="rounded-2xl bg-surface-100 p-4">
        <p className="text-sm font-semibold text-navy-900">{t("toneTitle")}</p>
        <p className="text-xs text-navy-400 mb-2">{t("toneNote")}</p>
        <div className="flex gap-4 text-sm text-navy-700">
          <span>
            {t("fitzpatrick")}: <b>{formatBnNumber(result.toneGroup.fitzpatrick)}</b>
          </span>
          <span>
            {t("monk")}: <b>{formatBnNumber(result.toneGroup.monk)}</b>
          </span>
          <span>
            ITA: <b>{n(result.ita, 0)}°</b>
          </span>
        </div>
      </div>

      {result.faceAcne && (
        <div className="rounded-2xl bg-surface-100 p-4 flex items-center justify-between">
          <span className="text-sm font-semibold text-navy-900">{t("faceAcneTitle")}</span>
          <span className="text-lg font-bold text-navy-900">{formatBnNumber(result.faceAcne.count)}</span>
        </div>
      )}

      <div className="space-y-2">
        {REGION_NAMES.map((name) => {
          const r = byName.get(name);
          if (!r) return null;
          const low = r.confidence < 0.5;
          return (
            <div key={name} className="rounded-2xl border border-surface-200 p-3">
              <div className="flex items-center justify-between mb-2">
                <span className="text-sm font-semibold text-navy-900">{t(`regions.${name}`)}</span>
                {low && <span className="text-[10px] text-amber-dark">{t("confidence.low")}</span>}
              </div>
              <div className="grid grid-cols-4 gap-2 text-center">
                <Cell label={t("metrics.redness")} value={n(r.rednessIdx)} />
                <Cell label={t("metrics.spots")} value={formatBnNumber(r.spotCount)} />
                <Cell label={t("metrics.shine")} value={formatBnPercent(r.shineIdx * 100)} />
                <Cell label={t("metrics.texture")} value={n(r.textureIdx)} />
                {r.acneLesions !== undefined && <Cell label={t("metrics.acne")} value={formatBnNumber(r.acneLesions.length)} />}
                {r.wrinkleDensity !== undefined && (
                  <Cell label={`${t("metrics.wrinkle")} (${t("experimental")})`} value={formatBnPercent(r.wrinkleDensity * 100)} muted />
                )}
              </div>
            </div>
          );
        })}
      </div>

      {result.models?.wrinkle?.experimental && (
        <p className="rounded-2xl bg-amber-light p-3 text-xs text-amber-dark">{t("wrinkleExperimental")}</p>
      )}

      <div className="flex gap-2 rounded-2xl bg-soft-blue-light p-3 text-xs text-soft-blue-dark">
        <Info size={16} className="mt-0.5 shrink-0" />
        <p>
          {t("visibleOnly")} {t("notDiagnosis")}
        </p>
      </div>
    </div>
  );
}

function Cell({ label, value, muted }: { label: string; value: string; muted?: boolean }) {
  return (
    <div>
      <p className="text-[10px] text-navy-400 leading-tight">{label}</p>
      <p className={`text-base font-bold ${muted ? "text-navy-400" : "text-navy-900"}`}>{value}</p>
    </div>
  );
}
