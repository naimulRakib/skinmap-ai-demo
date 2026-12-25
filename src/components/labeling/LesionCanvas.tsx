"use client";

import { useRef, useState, type PointerEvent } from "react";
import type { Lesion, LesionClass } from "@/contracts";

export const CLASS_INFO: Record<LesionClass, { bn: string; color: string }> = {
  comedone: { bn: "ব্ল্যাক/হোয়াইটহেড", color: "#38bdf8" },
  papule: { bn: "প্যাপিউল", color: "#f43f5e" },
  pustule: { bn: "পুঁজযুক্ত (পাস্টিউল)", color: "#facc15" },
  nodule: { bn: "নডিউল", color: "#c026d3" },
  pih: { bn: "ব্রণের পরের দাগ", color: "#fb923c" },
  melasma: { bn: "মেছতা", color: "#a3e635" },
  other: { bn: "অন্যান্য", color: "#f8fafc" },
};
const DEFAULT_R = 0.014;

interface Props {
  src: string;
  lesions: Lesion[];
  suggestions: Lesion[];
  cls: LesionClass;
  selected: number | null;
  onSelect: (i: number | null) => void;
  onChange: (l: Lesion[]) => void;
  onAccept: (i: number) => void;
}

/** Click = new mark, drag while creating = its size, click a mark = select, click a dashed suggestion = accept. */
export function LesionCanvas({ src, lesions, suggestions, cls, selected, onSelect, onChange, onAccept }: Props) {
  const box = useRef<HTMLDivElement>(null);
  const [size, setSize] = useState<[number, number] | null>(null);
  const [draft, setDraft] = useState<Lesion | null>(null);

  const at = (e: PointerEvent) => {
    const b = box.current!.getBoundingClientRect();
    const c = (v: number) => Math.min(1, Math.max(0, v));
    return { x: c((e.clientX - b.left) / b.width), y: c((e.clientY - b.top) / b.height), ratio: b.height / b.width };
  };
  const finish = () => {
    if (!draft) return;
    onChange([...lesions, draft]);
    onSelect(lesions.length);
    setDraft(null);
  };
  const ratio = size ? size[1] / size[0] : 1;
  const ring = (l: Lesion, key: string, o: { dashed?: boolean; on?: boolean; click?: () => void }) => (
    <g key={key} onPointerDown={o.click && ((e) => { e.stopPropagation(); o.click!(); })} style={{ cursor: o.click ? "pointer" : undefined }}>
      <circle cx={l.x * 1000} cy={l.y * 1000 * ratio} r={l.r * 1000} fill={o.on ? `${CLASS_INFO[l.cls].color}55` : "transparent"} stroke="#0f172a" strokeWidth={o.on ? 7 : 5} opacity={0.6} strokeDasharray={o.dashed ? "10 7" : undefined} />
      <circle cx={l.x * 1000} cy={l.y * 1000 * ratio} r={l.r * 1000} fill="none" stroke={CLASS_INFO[l.cls].color} strokeWidth={o.on ? 4 : 2.5} strokeDasharray={o.dashed ? "10 7" : undefined} />
    </g>
  );

  return (
    <div ref={box} data-testid="lesion-canvas" className="relative w-full touch-none select-none overflow-hidden rounded-2xl bg-slate-200" style={{ cursor: "crosshair" }}
      onPointerDown={(e) => { e.currentTarget.setPointerCapture(e.pointerId); const p = at(e); setDraft({ x: p.x, y: p.y, r: DEFAULT_R, cls }); }}
      onPointerMove={(e) => { if (!draft) return; const p = at(e); setDraft({ ...draft, r: Math.min(0.25, Math.max(DEFAULT_R, Math.hypot(p.x - draft.x, (p.y - draft.y) * p.ratio))) }); }}
      onPointerUp={finish} onPointerCancel={() => setDraft(null)}>
      {/* eslint-disable-next-line @next/next/no-img-element -- private, cookie-protected image */}
      <img src={src} alt="লেবেল করার জন্য মুখের ছবি" draggable={false} className="block w-full" onLoad={(e) => setSize([e.currentTarget.naturalWidth, e.currentTarget.naturalHeight])} />
      {size && (
        <svg viewBox={`0 0 1000 ${1000 * ratio}`} className="absolute inset-0 h-full w-full">
          {suggestions.map((l, i) => ring(l, `s${i}`, { dashed: true, click: () => onAccept(i) }))}
          {lesions.map((l, i) => ring(l, `l${i}`, { on: i === selected, click: () => onSelect(i) }))}
          {draft && ring(draft, "draft", { on: true })}
        </svg>
      )}
    </div>
  );
}
