"use client";

import Link from "next/link";
import { useCallback, useEffect, useRef, useState } from "react";
import { OpenApp } from "@/components/landing/OpenApp";
import { LAYERS, NOTE, PARTS, READINGS, SCENES, SIGNAL_TEXT, SKIN_NOTE, ZONE_NAMES, type SceneId, type SignalId, type ZoneId } from "./copy";
import type { ProbeScene } from "./scene";
import "@/components/landing/landing.css";
import "./probe.css";

const ZONES = Object.keys(READINGS) as ZoneId[];
const SIGNALS = Object.keys(SIGNAL_TEXT) as SignalId[];

export function ProbePage() {
  const host = useRef<HTMLDivElement>(null), canvas = useRef<HTMLCanvasElement>(null), labels = useRef(new Map<string, HTMLElement>()), scene = useRef<ProbeScene | null>(null);
  const [state, setState] = useState<"loading" | "ready" | "failed">("loading");
  const [at, setAt] = useState<SceneId>("face");
  const [signal, setSignal] = useState<SignalId>("tewl");
  const [zone, setZone] = useState<ZoneId>("leftCheek");

  useEffect(() => {
    let gone = false;
    void (async () => {
      try {
        const { createProbeScene } = await import("./scene");
        const s = await createProbeScene(host.current!, canvas.current!, () => labels.current, setZone, matchMedia("(prefers-reduced-motion: reduce)").matches);
        if (gone) return s.dispose();
        scene.current = s;
        setState("ready");
      } catch (e) {
        console.warn("3D view", e);
        if (!gone) setState("failed");
      }
    })();
    return () => { gone = true; scene.current?.dispose(); scene.current = null; };
  }, []);

  const go = useCallback((id: SceneId) => { setAt(id); scene.current?.show(id); }, []);
  useEffect(() => { // a presenter's remote control sends arrow or page keys
    const key = (e: KeyboardEvent) => {
      const step = { ArrowRight: 1, PageDown: 1, ArrowLeft: -1, PageUp: -1 }[e.key];
      const next = step && SCENES[SCENES.findIndex((s) => s.id === at) + step];
      if (next) { e.preventDefault(); go(next.id); }
    };
    addEventListener("keydown", key);
    return () => removeEventListener("keydown", key);
  }, [at, go]);

  const pin = (id: string) => (el: HTMLElement | null) => { if (el) labels.current.set(id, el); else labels.current.delete(id); };
  const pick = (s: SignalId) => { setSignal(s); scene.current?.signal(s); };
  const s = SCENES.find((x) => x.id === at)!, sig = SIGNAL_TEXT[signal];

  return (
    <div className="lp pb" lang="bn" data-scene={at} data-state={state}>
      <header className="pb-bar">
        <Link href="/bn" className="lp-brand">স্কিনম্যাপ</Link>
        <nav aria-label="3D দৃশ্য">
          {SCENES.map((x) => <button key={x.id} aria-pressed={x.id === at} onClick={() => go(x.id)}>{x.tab}</button>)}
        </nav>
        <OpenApp lang="bn" />
      </header>

      <div ref={host} className="pb-stage">
        <canvas ref={canvas} aria-label="ত্বকের প্রোবের 3D মডেল। টেনে ঘোরানো যায়।" role="img" />
        {Object.entries(PARTS).map(([id, [name, part, side]]) => <div key={id} ref={pin(id)} className={`pb-label ${side ?? ""}`} aria-hidden={at !== "inside"}><span><b>{name}</b>{part}</span></div>)}
        {SIGNALS.map((x) => <div key={x} ref={pin(`sig-${x}`)} className="pb-pick"><button aria-pressed={x === signal} onClick={() => pick(x)} tabIndex={at === "skin" ? 0 : -1}>{SIGNAL_TEXT[x].name}</button></div>)}
        {Object.entries(LAYERS).map(([id, name]) => <div key={id} ref={pin(`layer-${id}`)} className="pb-layer" aria-hidden={at !== "skin"}><span>{name}</span></div>)}
        {state !== "ready" && <p className="pb-wait" role="status">{state === "loading" ? "3D মডেল আসছে…" : "এই ব্রাউজারে 3D দেখানো যাচ্ছে না। Chrome-এর নতুন সংস্করণে খুলুন।"}</p>}
      </div>

      <main className="pb-text" aria-live="polite">
        <h1>{s.title}</h1>
        {at === "skin" ? <><div className="pb-zones pb-small" role="group" aria-label="কোন মাপ">{SIGNALS.map((x) => <button key={x} aria-pressed={x === signal} onClick={() => pick(x)}>{SIGNAL_TEXT[x].name}</button>)}</div><h2>{sig.name}</h2><p>{sig.what}</p><p>{sig.why}</p></> : <p>{s.text}</p>}
        {at === "app" && <div className="pb-zones" role="group" aria-label="কোথায় মাপবেন">{ZONES.map((z) => <button key={z} aria-pressed={z === zone} onClick={() => { setZone(z); scene.current?.zone(z); }}>{ZONE_NAMES[z]}</button>)}</div>}
      </main>
      <p className="pb-note">{NOTE}{at === "skin" && ` ${SKIN_NOTE}`}</p>
    </div>
  );
}
