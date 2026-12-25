"use client";

import { useState, type ReactNode } from "react";
import { bnDigits } from "@/lib/format-bn";

/**
 * Small inline-SVG charts for the doctor portal (no chart dependency).
 * One series per chart (small multiples), 2px lines, recessive grid, crosshair + tooltip on hover,
 * a shaded healthy-range band where a reference exists. Text uses text inks, never the series colour.
 */

export const INK = { primary: "#191919", secondary: "#666666", grid: "#e7e7e7", axis: "#c2c2c2", series: "#257de0", band: "#e8f3e9", muted: "#9c9c9c" };

const shortDate = (iso: string) => {
  const d = new Date(`${iso}T00:00:00Z`);
  return d.toLocaleDateString("bn-BD", { day: "numeric", month: "short", timeZone: "UTC" });
};

/** Tooltip anchored at `pct` (0-100) across the chart, kept inside the frame. */
function Tooltip({ pct, children }: { pct: number; children: ReactNode }) {
  const left = Math.min(85, Math.max(15, pct));
  return (
    <div className="pointer-events-none absolute -top-2 z-10 w-32 -translate-x-1/2 rounded-lg bg-white px-2.5 py-1.5 text-[11px] shadow-[0_2px_10px_rgba(0,0,0,0.12)] ring-1 ring-black/10" style={{ left: `${left}%` }}>
      {children}
    </div>
  );
}

export interface Point {
  date: string;
  value: number | null;
}

/** Line chart for one measurement over days. Gaps (null) break the line; points are drawn where data exists. */
export function MetricChart({ title, unit, points, band, digits = 1, height = 120 }: { title: string; unit?: string; points: Point[]; band?: [number, number]; digits?: number; height?: number }) {
  const [hover, setHover] = useState<number | null>(null);
  const W = 320, H = height, padL = 34, padR = 8, padT = 10, padB = 20;
  const vals = points.map((p) => p.value).filter((v): v is number => v !== null);
  const latest = [...points].reverse().find((p) => p.value !== null);
  if (vals.length === 0) {
    return (
      <figure className="rounded-2xl bg-white p-4 ring-1 ring-black/10">
        <figcaption className="text-sm font-semibold" style={{ color: INK.primary }}>{title}</figcaption>
        <p className="mt-6 text-xs" style={{ color: INK.secondary }}>এই সময়ে মাপা হয়নি</p>
      </figure>
    );
  }
  let lo = Math.min(...vals, ...(band ?? [])), hi = Math.max(...vals, ...(band ?? []));
  const pad = (hi - lo || 1) * 0.12;
  lo -= pad; hi += pad;
  const x = (i: number) => padL + (i / Math.max(1, points.length - 1)) * (W - padL - padR);
  const y = (v: number) => padT + (1 - (v - lo) / (hi - lo)) * (H - padT - padB);
  const segs: string[] = [];
  let cur = "";
  points.forEach((p, i) => {
    if (p.value === null) { if (cur) segs.push(cur); cur = ""; return; }
    cur += `${cur ? "L" : "M"}${x(i).toFixed(1)},${y(p.value).toFixed(1)}`;
  });
  if (cur) segs.push(cur);
  const ticks = [lo + pad, (lo + hi) / 2, hi - pad];
  const fmt = (v: number) => bnDigits(v.toFixed(digits));
  const onMove = (e: React.MouseEvent<SVGSVGElement>) => {
    const r = e.currentTarget.getBoundingClientRect();
    const px = ((e.clientX - r.left) / r.width) * W;
    setHover(Math.max(0, Math.min(points.length - 1, Math.round(((px - padL) / (W - padL - padR)) * (points.length - 1)))));
  };
  const hp = hover !== null ? points[hover] : null;

  return (
    <figure className="rounded-2xl bg-white p-4 ring-1 ring-black/10">
      <div className="flex items-baseline justify-between">
        <figcaption className="text-sm font-semibold" style={{ color: INK.primary }}>{title}</figcaption>
        {latest?.value !== null && latest && <span className="text-sm tabular-nums" style={{ color: INK.primary }}>{fmt(latest.value!)}{unit ? <span style={{ color: INK.secondary }}> {unit}</span> : null}</span>}
      </div>
      {band && <p className="text-[11px]" style={{ color: INK.secondary }}>রঙিন অংশ: স্বাভাবিক সীমা {bnDigits(band[0])}–{bnDigits(band[1])}{unit ? ` ${unit}` : ""}</p>}
      <div className="relative mt-2">
        <svg viewBox={`0 0 ${W} ${H}`} className="w-full touch-none" role="img" aria-label={`${title}: ${bnDigits(vals.length)}টি মাপ, শেষটি ${latest?.value !== null && latest ? fmt(latest.value!) : "নেই"}`} onMouseMove={onMove} onMouseLeave={() => setHover(null)}>
          {band && <rect x={padL} width={W - padL - padR} y={y(band[1])} height={Math.max(0, y(band[0]) - y(band[1]))} fill={INK.band} />}
          {ticks.map((t) => (
            <g key={t}>
              <line x1={padL} x2={W - padR} y1={y(t)} y2={y(t)} stroke={INK.grid} strokeWidth={1} />
              <text x={padL - 6} y={y(t) + 3} textAnchor="end" fontSize={9} fill={INK.secondary}>{fmt(t)}</text>
            </g>
          ))}
          <line x1={padL} x2={W - padR} y1={H - padB} y2={H - padB} stroke={INK.axis} strokeWidth={1} />
          <text x={padL} y={H - 5} fontSize={9} fill={INK.secondary}>{shortDate(points[0].date)}</text>
          <text x={W - padR} y={H - 5} fontSize={9} fill={INK.secondary} textAnchor="end">{shortDate(points[points.length - 1].date)}</text>
          {segs.map((d, i) => <path key={i} d={d} fill="none" stroke={INK.series} strokeWidth={2} strokeLinejoin="round" strokeLinecap="round" />)}
          {points.map((p, i) => (p.value === null ? null : <circle key={i} cx={x(i)} cy={y(p.value)} r={2} fill={INK.series} />))}
          {hp && hover !== null && (
            <g>
              <line x1={x(hover)} x2={x(hover)} y1={padT} y2={H - padB} stroke={INK.axis} strokeWidth={1} />
              {hp.value !== null && <circle cx={x(hover)} cy={y(hp.value)} r={4.5} fill={INK.series} stroke="#fff" strokeWidth={2} />}
            </g>
          )}
        </svg>
        {hp && hover !== null && (
          <Tooltip pct={(x(hover) / W) * 100}>
            <div style={{ color: INK.secondary }}>{shortDate(hp.date)}</div>
            <div className="font-semibold tabular-nums" style={{ color: INK.primary }}>{hp.value === null ? "মাপ নেই" : `${fmt(hp.value)}${unit ? ` ${unit}` : ""}`}</div>
          </Tooltip>
        )}
      </div>
    </figure>
  );
}

/** Daily bars (e.g. routine adherence %). Missing days are shown as a thin baseline tick. */
export function DailyBars({ title, points, max = 100, unit = "%", onSelect, selected }: { title: string; points: Point[]; max?: number; unit?: string; onSelect?: (i: number) => void; selected?: number | null }) {
  const [hover, setHover] = useState<number | null>(null);
  const W = 640, H = 120, padL = 30, padB = 20, padT = 8, gap = 2;
  const bw = (W - padL) / points.length - gap;
  const y = (v: number) => padT + (1 - v / max) * (H - padT - padB);
  const hp = hover !== null ? points[hover] : null;
  return (
    <figure className="rounded-2xl bg-white p-4 ring-1 ring-black/10">
      <figcaption className="text-sm font-semibold" style={{ color: INK.primary }}>{title}</figcaption>
      <div className="relative mt-2">
        <svg viewBox={`0 0 ${W} ${H}`} className="w-full" role="img" aria-label={title} onMouseLeave={() => setHover(null)}>
          {[0, 50, 100].map((t) => (
            <g key={t}>
              <line x1={padL} x2={W} y1={y((t / 100) * max)} y2={y((t / 100) * max)} stroke={t === 0 ? INK.axis : INK.grid} strokeWidth={1} />
              <text x={padL - 6} y={y((t / 100) * max) + 3} textAnchor="end" fontSize={9} fill={INK.secondary}>{bnDigits(Math.round((t / 100) * max))}</text>
            </g>
          ))}
          {points.map((p, i) => {
            const bx = padL + i * (bw + gap);
            const v = p.value ?? 0;
            const h = Math.max(0, H - padB - y(v));
            const r = Math.min(4, bw / 2, h);
            return (
              <g key={p.date} onMouseEnter={() => setHover(i)} onClick={() => onSelect?.(i)} style={{ cursor: onSelect ? "pointer" : undefined }}>
                <rect x={bx - gap / 2} y={padT} width={bw + gap} height={H - padT - padB} fill="transparent" />
                {p.value === null ? (
                  <rect x={bx} y={H - padB - 2} width={bw} height={2} fill={INK.grid} />
                ) : (
                  <path d={`M${bx},${H - padB} V${y(v) + r} Q${bx},${y(v)} ${bx + r},${y(v)} H${bx + bw - r} Q${bx + bw},${y(v)} ${bx + bw},${y(v) + r} V${H - padB} Z`}
                    fill={INK.series} opacity={selected !== undefined && selected !== null && selected !== i ? 0.35 : 1} />
                )}
              </g>
            );
          })}
          <text x={padL} y={H - 5} fontSize={9} fill={INK.secondary}>{points[0] && shortDate(points[0].date)}</text>
          <text x={W} y={H - 5} fontSize={9} fill={INK.secondary} textAnchor="end">{points.length > 0 && shortDate(points[points.length - 1].date)}</text>
        </svg>
        {hp && hover !== null && (
          <Tooltip pct={((padL + hover * (bw + gap) + bw / 2) / W) * 100}>
            <div style={{ color: INK.secondary }}>{shortDate(hp.date)}</div>
            <div className="font-semibold tabular-nums" style={{ color: INK.primary }}>{hp.value === null ? "চেক-ইন নেই" : `${bnDigits(Math.round(hp.value))}${unit}`}</div>
          </Tooltip>
        )}
      </div>
    </figure>
  );
}

/** 14-point sparkline of the symptom index: muted line, the latest point in the accent. */
export function Sparkline({ values, width = 96, height = 28 }: { values: (number | null)[]; width?: number; height?: number }) {
  const v = values.map((x, i) => [i, x] as const).filter((p): p is readonly [number, number] => p[1] !== null);
  if (v.length < 2) return <span className="text-[11px]" style={{ color: INK.secondary }}>তথ্য নেই</span>;
  const lo = Math.min(...v.map((p) => p[1])), hi = Math.max(...v.map((p) => p[1]));
  const x = (i: number) => 2 + (i / (values.length - 1)) * (width - 4);
  const y = (val: number) => 3 + (1 - (val - lo) / (hi - lo || 1)) * (height - 6);
  const d = v.map((p, k) => `${k ? "L" : "M"}${x(p[0]).toFixed(1)},${y(p[1]).toFixed(1)}`).join("");
  const last = v[v.length - 1];
  return (
    <svg width={width} height={height} viewBox={`0 0 ${width} ${height}`} role="img" aria-label={`লক্ষণ সূচক, শেষ মান ${bnDigits(last[1])}`}>
      <path d={d} fill="none" stroke={INK.muted} strokeWidth={1.5} strokeLinejoin="round" />
      <circle cx={x(last[0])} cy={y(last[1])} r={3} fill={INK.series} />
    </svg>
  );
}

/** One whole split into parts (status distribution). Labels + counts are listed below, so colour is never alone. */
export function SegmentedBar({ parts }: { parts: { label: string; value: number; color: string; icon: ReactNode }[] }) {
  const total = parts.reduce((a, p) => a + p.value, 0) || 1;
  const shown = parts.filter((p) => p.value > 0);
  return (
    <div>
      <div className="flex h-3 w-full gap-[2px] overflow-hidden rounded-full" role="img" aria-label={shown.map((p) => `${p.label} ${p.value}`).join(", ")}>
        {shown.map((p) => <div key={p.label} style={{ width: `${(p.value / total) * 100}%`, background: p.color }} />)}
      </div>
      <ul className="mt-3 flex flex-wrap gap-x-4 gap-y-1">
        {parts.map((p) => (
          <li key={p.label} className="inline-flex items-center gap-1.5 text-xs" style={{ color: INK.secondary }}>
            <span className="inline-block h-2.5 w-2.5 rounded-full" style={{ background: p.color }} />
            {p.icon}
            <span style={{ color: INK.primary }}>{p.label}</span> <span className="tabular-nums">{bnDigits(p.value)}</span>
          </li>
        ))}
      </ul>
    </div>
  );
}
