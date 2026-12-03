"use client";

import { useTranslations } from "next-intl";
import { Info, BatteryMedium, RefreshCw, Bluetooth } from "lucide-react";
import { SENSOR_ZONES } from "@/contracts";
import { MetricTile } from "@/components/sensor/MetricTile";
import { useSensor } from "@/hooks/useSensor";
import { interpret, levelOf, type MetricKey } from "@/core/sensor/interpret";
import { latestByZone, useSensorStore } from "@/store/sensor-store";
import { formatBnNumber, formatBnPercent } from "@/lib/format-bn";

const num = (v: number, digits = 1) => formatBnNumber(v, { maximumFractionDigits: digits, minimumFractionDigits: digits });

export default function SensorPage() {
  const t = useTranslations("sensor");
  const s = useSensor();
  const measurements = useSensorStore((st) => st.measurements);
  const latest = measurements[0];
  const byZone = latestByZone(measurements);

  const connected = s.status === "connected";
  const p = s.packet;
  const onSkin = connected && !!p?.contact;
  const measuring = s.progress !== null;

  const statusDot =
    s.status === "connected" ? "bg-teal-500" : s.status === "connecting" ? "bg-amber animate-pulse" : s.status === "idle" ? "bg-navy-300" : "bg-coral";
  const statusText =
    s.status === "connected" ? t("connected") : s.status === "connecting" ? t("connecting") : s.status === "idle" ? t("notConnected") : t("disconnected");

  /** live value cell: dash unless the probe is on skin */
  const live = (v: number | undefined, digits = 1) => (onSkin && v !== undefined ? num(v, digits) : "--");
  const liveLevel = (key: MetricKey, v: number | undefined) => (onSkin && v !== undefined ? levelOf(key, v) : undefined);

  return (
    <div className="p-6 pb-24">
      <header className="mb-6">
        <h1 className="font-display text-2xl font-bold text-navy-900 mb-2">{t("title")}</h1>
        <p className="text-navy-500 text-sm">{s.source === "ble" ? t("subtitleBle") : t("subtitle")}</p>
      </header>

      {/* Device + zone */}
      <section className="bg-white rounded-3xl p-5 shadow-card border border-surface-200 mb-5">
        <div className="flex items-center justify-between mb-4">
          <h2 className="font-semibold text-navy-900">{t("deviceCard")}</h2>
          <div className="flex items-center gap-2">
            <span className={`w-2.5 h-2.5 rounded-full ${statusDot}`} />
            <span className="text-xs text-navy-400">{statusText}</span>
          </div>
        </div>

        <p className="text-xs text-navy-400 mb-2">{t("sourceTitle")}</p>
        <div className="flex gap-2 mb-4" role="group" aria-label={t("sourceTitle")}>
          {(["sim", "ble"] as const).map((k) => (
            <button
              key={k}
              onClick={() => s.setSource(k)}
              aria-pressed={s.source === k}
              className={`min-h-12 flex-1 rounded-chip px-4 text-sm font-medium transition-colors ${
                s.source === k ? "bg-navy-900 text-white" : "bg-surface-100 text-navy-700"
              }`}
            >
              {k === "sim" ? t("sourceSim") : t("sourceBle")}
            </button>
          ))}
        </div>

        {/* Not connected: say why and offer the right action for this source */}
        {s.source === "sim" && s.status === "disconnected" && (
          <div className="rounded-2xl bg-amber-light p-4 text-sm text-amber-dark mb-2">
            <p className="font-semibold mb-1">{t("offlineTitle")}</p>
            <p className="text-xs break-words mb-3">{t("offlineHelp")}</p>
            <button
              onClick={s.reconnect}
              className="min-h-12 inline-flex items-center gap-2 rounded-chip bg-white px-4 text-sm font-medium text-navy-900"
            >
              <RefreshCw size={16} /> {t("retry")}
            </button>
          </div>
        )}

        {s.source === "ble" && !s.bleSupported && (
          <div className="rounded-2xl bg-amber-light p-4 text-sm text-amber-dark mb-2">{t("bleUnsupported")}</div>
        )}

        {s.source === "ble" && s.bleSupported && !connected && (
          <div className="rounded-2xl bg-surface-100 p-4 text-sm text-navy-700 mb-2">
            <p className="text-xs mb-3">{s.status === "disconnected" ? t("bleLost") : t("bleHelp")}</p>
            <button
              onClick={s.connect}
              disabled={s.status === "connecting"}
              className="min-h-12 inline-flex items-center gap-2 rounded-chip bg-teal px-4 text-sm font-semibold text-white disabled:opacity-60"
            >
              <Bluetooth size={16} /> {s.status === "disconnected" ? t("bleReconnect") : t("bleConnect")}
            </button>
          </div>
        )}

        {connected && (
          <>
            <p className="text-xs text-navy-400 mb-2">{t("zoneTitle")}</p>
            <div className="flex flex-wrap gap-2 mb-4" role="group" aria-label={t("zoneTitle")}>
              {SENSOR_ZONES.map((z) => (
                <button
                  key={z}
                  onClick={() => s.setZone(z)}
                  aria-pressed={s.zone === z}
                  className={`min-h-12 rounded-chip px-4 text-sm font-medium transition-colors ${
                    s.zone === z ? "bg-teal text-white shadow-teal-sm" : "bg-surface-100 text-navy-700"
                  }`}
                >
                  {t(`zones.${z}`)}
                </button>
              ))}
            </div>

            {s.source === "sim" && s.scenarios.length > 0 && (
              <label className="block text-xs text-navy-400 mb-4">
                {t("scenarioLabel")}
                <select
                  value={s.scenario ?? ""}
                  onChange={(e) => s.setScenario(e.target.value)}
                  className="mt-1 block w-full min-h-12 rounded-xl border border-surface-200 bg-white px-3 text-sm text-navy-900"
                >
                  {s.scenarios.map((id) => (
                    <option key={id} value={id}>
                      {t.has(`scenarios.${id}`) ? t(`scenarios.${id}`) : id}
                    </option>
                  ))}
                </select>
              </label>
            )}

            <div className="flex items-center justify-between text-xs text-navy-500">
              <span className={onSkin ? "text-teal-700 font-medium" : ""}>{onSkin ? t("onSkin") : t("inAir")}</span>
              {s.source === "ble" && s.deviceName && (
                <span className="truncate mx-2">
                  {t("deviceName")}: {s.deviceName}
                </span>
              )}
              {p && (
                <span className="inline-flex items-center gap-1">
                  <BatteryMedium size={14} /> {formatBnNumber(Math.round(p.batteryPct))}%
                </span>
              )}
            </div>
          </>
        )}

        {s.notice && (
          <p
            role="status"
            className={`mt-3 rounded-xl p-3 text-xs ${s.notice.kind === "calibrated" ? "bg-teal-50 text-teal-700" : "bg-coral-light text-coral-dark"}`}
          >
            {s.notice.kind === "calibrated"
              ? `${t("noticeCalibrated")}${s.notice.detail && t.has(`calibrate.${s.notice.detail}`) ? `: ${t(`calibrate.${s.notice.detail}`)}` : ""}`
              : s.notice.detail && t.has(`errors.${s.notice.detail}`) ? t(`errors.${s.notice.detail}`) : t("errors.generic")}
          </p>
        )}
      </section>

      {/* Calibration (real probe only) */}
      {s.source === "ble" && connected && (
        <section className="bg-white rounded-3xl p-5 shadow-card border border-surface-200 mb-5">
          <h2 className="font-semibold text-navy-900 mb-1">{t("calibrationTitle")}</h2>
          <p className="text-xs text-navy-400 mb-3">{t("calibrationHint")}</p>
          <div className="grid grid-cols-2 gap-2">
            {(["ph4", "ph7", "whiteTile", "dry"] as const).map((k) => (
              <button key={k} onClick={() => s.calibrate(k)} className="min-h-12 rounded-xl bg-surface-100 px-3 text-xs font-medium text-navy-800">
                {t(`calibrate.${k}`)}
              </button>
            ))}
          </div>
        </section>
      )}

      {/* Live readings */}
      <section className="bg-white rounded-3xl p-5 shadow-card border border-surface-200 mb-5">
        <div className="grid grid-cols-2 gap-3 mb-5">
          <MetricTile label={t("temperature")} value={connected && p ? num(p.ambientTempC) : "--"} unit="°সে" muted={!connected || !p} />
          <MetricTile label={t("humidity")} value={connected && p ? formatBnPercent(p.ambientRH) : "--"} muted={!connected || !p} />
        </div>

        <h3 className="text-sm font-semibold text-navy-800 mb-3">{t("liveTitle")}</h3>
        <div className="grid grid-cols-3 gap-3 mb-5">
          {(
            [
              ["hydration", p?.hydrationAU, 0, undefined],
              ["ph", p?.ph, 1, undefined],
              ["tewl", p?.tewl, 0, "g/m²h"],
              ["sebum", p?.sebumUgCm2, 0, "µg/cm²"],
              ["erythema", p?.erythemaIndex, 0, undefined],
              ["skinTemp", p?.skinTempC, 1, "°সে"],
            ] as const
          ).map(([key, v, digits, unit]) => {
            const lvl = key === "skinTemp" ? undefined : liveLevel(key, v);
            return (
              <MetricTile
                key={key}
                label={t(`metrics.${key}`)}
                value={live(v, digits)}
                unit={unit}
                level={lvl}
                levelLabel={lvl ? t(`levels.${lvl}`) : undefined}
                muted={!onSkin}
              />
            );
          })}
        </div>

        {measuring ? (
          <div>
            <p className="text-sm text-navy-700 mb-2">{onSkin ? t("measuring") : t("placeProbe")}</p>
            <div
              className="h-2 w-full bg-surface-100 rounded-full overflow-hidden mb-3"
              role="progressbar"
              aria-valuemin={0}
              aria-valuemax={100}
              aria-valuenow={Math.round((s.progress ?? 0) * 100)}
            >
              <div className="h-full bg-teal rounded-full transition-all duration-200" style={{ width: `${(s.progress ?? 0) * 100}%` }} />
            </div>
            <button onClick={s.cancelMeasurement} className="min-h-12 w-full rounded-chip bg-surface-100 text-sm font-medium text-navy-700">
              {t("cancel")}
            </button>
          </div>
        ) : (
          <button
            onClick={s.startMeasurement}
            disabled={!connected}
            className="min-h-12 w-full rounded-chip bg-teal text-white font-semibold shadow-teal-sm disabled:opacity-50"
          >
            {t("measureCta")}
          </button>
        )}
      </section>

      {/* Latest measurement */}
      <section className="bg-white rounded-3xl p-5 shadow-card border border-surface-200 mb-5">
        <h2 className="font-semibold text-navy-900 mb-1">{t("resultTitle")}</h2>
        {latest ? (
          <>
            <p className="text-xs text-navy-400 mb-4">
              {t(`zones.${latest.zone}`)} · {t("quality")} {formatBnPercent(latest.quality * 100)}
            </p>
            <div className="grid grid-cols-3 gap-3 mb-4">
              {interpret(latest).map((m) => (
                <MetricTile
                  key={m.key}
                  label={t(`metrics.${m.key}`)}
                  value={num(m.value, m.key === "ph" ? 1 : 0)}
                  level={m.level}
                  levelLabel={t(`levels.${m.level}`)}
                />
              ))}
            </div>
            {latest.melaninIndex !== undefined && (
              <div className="pt-3 border-t border-surface-100">
                <div className="flex justify-between text-xs mb-1">
                  <span className="text-navy-700 font-medium">{t("metrics.melanin")}</span>
                  <span className="text-teal-600 font-bold">{num(latest.melaninIndex, 0)}</span>
                </div>
                <div className="h-2 w-full bg-surface-100 rounded-full overflow-hidden">
                  <div className="h-full bg-teal rounded-full" style={{ width: `${Math.min(100, latest.melaninIndex)}%` }} />
                </div>
              </div>
            )}
          </>
        ) : (
          <p className="text-sm text-navy-500 mt-2">{t("noMeasurement")}</p>
        )}
      </section>

      {/* Zone map */}
      {Object.keys(byZone).length > 0 && (
        <section className="bg-white rounded-3xl p-5 shadow-card border border-surface-200 mb-5">
          <h2 className="font-semibold text-navy-900 mb-3">{t("zoneMapTitle")}</h2>
          <ul className="space-y-2">
            {SENSOR_ZONES.map((z) => {
              const m = byZone[z];
              if (!m) return null;
              const lvl = levelOf("hydration", m.hydrationAU);
              return (
                <li key={z} className="flex items-center justify-between text-sm">
                  <span className="text-navy-700">{t(`zones.${z}`)}</span>
                  <span className="text-navy-900 font-semibold">
                    {num(m.hydrationAU, 0)} <span className="text-xs font-normal text-navy-400">({t(`levels.${lvl}`)})</span>
                  </span>
                </li>
              );
            })}
          </ul>
        </section>
      )}

      <div className="bg-soft-blue-light border border-soft-blue/30 rounded-2xl p-4 flex gap-3 text-sm text-soft-blue-dark mb-3">
        <Info size={20} className="shrink-0 mt-0.5" />
        <p>
          {t("disclaimer")} {s.source === "sim" ? `${t("simulated")}। ` : ""}{t("wellnessNote")}
        </p>
      </div>
    </div>
  );
}
