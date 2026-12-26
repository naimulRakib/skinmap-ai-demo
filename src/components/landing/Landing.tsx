"use client";

import Image from "next/image";
import Link from "next/link";
import { useCallback, useEffect, useState, type ReactNode } from "react";
import { bnDigits } from "@/lib/format-bn";
import mesh from "./face-mesh.json";
import { AI, ASK, BUSINESS, CLOUD_BDT, CONCEPT, COVER, EVIDENCE, FUNDING, GLOBAL, LEFT_BDT, LOCAL, MARKET, PHASE1, PROBLEM, PRODUCT, SAFETY, SCALE, SENSOR, SLIDES, SOURCES, SOURCES_H, SOURCES_NOTE, UI, type Lang, type SlideId, type T } from "./copy";
import { OpenApp } from "./OpenApp";
import "./landing.css";

type P = { lang: Lang };
const num = (lang: Lang, n: number, o?: Intl.NumberFormatOptions) => new Intl.NumberFormat(lang === "bn" ? "bn-BD" : "en-IN", o).format(n);
const Src = ({ n, lang }: { n: number[]; lang: Lang }) => (n.length ? <sup>{n.map((i) => <a key={i} href={`#src-${i}`} aria-label={`${lang === "bn" ? "তথ্যসূত্র" : "source"} ${i}`}>[{lang === "bn" ? bnDigits(i) : i}]</a>)}</sup> : null);

/** The lit area is the statistic: 5.8% or 43.8% of the face. */
function Face({ lang }: P) {
  const [world, setWorld] = useState(true);
  // opens on the people, then shrinks once to what the AI was shown
  useEffect(() => { const id = setTimeout(() => setWorld(false), 1400); return () => clearTimeout(id); }, []);
  const pct = (n: number) => `${num(lang, n, { minimumFractionDigits: 1 })}%`;
  return (
    <div className="lp-face">
      <svg viewBox="30 -8 940 1016" role="img" aria-label={COVER.alt[lang]}>
        {mesh.people.map((d, i) => <path key={i} d={d} className="people" style={{ opacity: world ? 1 : 0, transitionDelay: `${(world ? i : mesh.people.length - i) * 28}ms` }} />)}
        <path d={mesh.seen} className="seen" />
        <path d={mesh.wire} className="wire" />
      </svg>
      <p className="lp-ask">{COVER.ask[lang]}<Src n={[29]} lang={lang} /></p>
      <div className="lp-pick">
        <button aria-pressed={!world} onClick={() => setWorld(false)}><b>{pct(5.8)}</b>{COVER.ai[lang]}</button>
        <button aria-pressed={world} onClick={() => setWorld(true)}><b>{pct(43.8)}</b>{COVER.world[lang]}</button>
      </div>
    </div>
  );
}

const COLS = 40;
const dot = (i: number) => `M${(i % COLS) * 15 + 7} ${Math.floor(i / COLS) * 15 + 2}a5 5 0 1 0 .01 0z`;
const DOTS = Array.from({ length: 895 }, (_, i) => i);
const [HARMED, USERS, REST] = [DOTS.slice(0, 118), DOTS.slice(118, 129), DOTS.slice(129)].map((g) => g.map(dot).join(""));

function Calculator({ lang }: P) {
  const [users, setUsers] = useState(1000);
  const left = Math.round(users * LEFT_BDT - CLOUD_BDT);
  return (
    <div className="lp-calc">
      <label htmlFor="lp-users">{BUSINESS.ask[lang]}</label>
      <input id="lp-users" type="range" min={0} max={5000} step={50} value={users} onChange={(e) => setUsers(+e.target.value)} />
      <output htmlFor="lp-users">
        <span><b>{num(lang, users)}</b></span>
        <span>{BUSINESS.out[lang]} <b>{left < 0 ? "−" : ""}৳{num(lang, Math.abs(left))}</b></span>
      </output>
      <p>{BUSINESS.outNote[lang]}</p>
    </div>
  );
}

/** Widths are the numbers, so the bars can be compared by eye. */
function Bars({ rows, lang }: { rows: [T, number][]; lang: Lang }) {
  const max = Math.max(...rows.map((r) => r[1]));
  return <dl className="lp-bars">{rows.map(([name, n]) => <div key={name.en}><dt>{name[lang]}</dt><dd><i style={{ width: `${(n / max) * 100}%` }} /><b>৳{num(lang, n)}</b></dd></div>)}</dl>;
}

function Rivals({ data, lang }: { data: typeof LOCAL | typeof GLOBAL; lang: Lang }) {
  return (
    <>
      <h2>{data.h[lang]}</h2>
      <table className="lp-table">
        <thead><tr>{data.th.map((h) => <th key={h.en} scope="col">{h[lang]}</th>)}</tr></thead>
        <tbody>{data.rows.map(([who, what, gap, src]) => <tr key={src}><th scope="row">{typeof who === "string" ? who : who[lang]}<Src n={[src]} lang={lang} /></th><td>{what[lang]}</td><td>{gap[lang]}</td></tr>)}</tbody>
      </table>
      <p className="lp-gap"><b>{data.gapH[lang]}</b>{data.gap[lang]}</p>
      <p className="lp-note">{data.note[lang]}</p>
    </>
  );
}

const BODY: Record<SlideId, (p: P) => ReactNode> = {
  cover: ({ lang }) => (
    <div className="lp-split">
      <div>
        <h1>{COVER.h[lang]}</h1>
        <p className="lp-lead">{COVER.p[lang]}</p>
        <div className="lp-acts"><OpenApp lang={lang} /><Link className="lp-more" href="/bn/probe">{UI.probe[lang]}</Link></div>
      </div>
      <Face lang={lang} />
    </div>
  ),
  problem: ({ lang }) => (
    <>
      <h2>{PROBLEM.h[lang]}</h2>
      <p className="lp-intro">{PROBLEM.p[lang]}</p>
      <div className="lp-split top">
        <div className="lp-dots">
          <svg viewBox={`0 0 ${COLS * 15} ${Math.ceil(895 / COLS) * 15}`} aria-hidden><path d={REST} fill="#e3bfae" /><path d={USERS} fill="#e9a400" /><path d={HARMED} fill="#b8341a" /></svg>
          <p>{PROBLEM.dots[lang]}<Src n={[5]} lang={lang} /></p>
        </div>
        <div>
          <p className="lp-key"><i style={{ background: "linear-gradient(90deg,#b8341a 50%,#e9a400 50%)" }} />{PROBLEM.used[lang]}</p>
          <p className="lp-key"><i style={{ background: "#b8341a" }} />{PROBLEM.harmed[lang]}</p>
          <dl className="lp-facts">{PROBLEM.facts.map(([a, b, n]) => <div key={a.en}><dt>{a[lang]}</dt><dd>{b[lang]}<Src n={n} lang={lang} /></dd></div>)}</dl>
        </div>
      </div>
    </>
  ),
  market: ({ lang }) => (
    <>
      <h2>{MARKET.h[lang]}</h2>
      <dl className="lp-nums">{MARKET.nums.map(([n, what, more, src]) => <div key={n.en}><dt>{n[lang]}</dt><dd><b>{what[lang]}</b>{more[lang]}<Src n={src} lang={lang} /></dd></div>)}</dl>
      <dl className="lp-why">{MARKET.why.map(([a, b, src]) => <div key={a.en}><dt>{a[lang]}</dt><dd>{b[lang]}<Src n={src} lang={lang} /></dd></div>)}</dl>
    </>
  ),
  concept: ({ lang }) => (
    <>
      <h2>{CONCEPT.h[lang]}</h2>
      <p className="lp-intro">{CONCEPT.p[lang]}</p>
      <ol className="lp-loop">{CONCEPT.loop.map(([a, b]) => <li key={a.en}><b>{a[lang]}</b><span>{b[lang]}</span></li>)}</ol>
      <div className="lp-layers">{CONCEPT.layers.map(([a, b, c]) => <div key={a.en}><h3>{a[lang]}</h3><p>{b[lang]}</p><em>{c[lang]}</em></div>)}</div>
    </>
  ),
  ai: ({ lang }) => (
    <>
      <h2>{AI.h[lang]}</h2>
      <ol className="lp-pipe">{AI.pipe.map(([a, b]) => <li key={a.en}><h3>{a[lang]}</h3><p>{b[lang]}</p></li>)}</ol>
      <p className="lp-intro">{AI.statesH[lang]}</p>
      <ul className="lp-states">{AI.states.map((s) => <li key={s.en}>{s[lang]}</li>)}</ul>
      <div className="lp-news"><h3>{AI.newH[lang]}</h3><dl>{AI.news.map(([a, b]) => <div key={a.en}><dt>{a[lang]}</dt><dd>{b[lang]}</dd></div>)}</dl></div>
    </>
  ),
  product: ({ lang }) => (
    <div className="lp-product">
      <div>
        <h2>{PRODUCT.h[lang]}</h2>
        <p className="lp-lead">{PRODUCT.p[lang]}</p>
        <div className="lp-acts"><OpenApp lang={lang} /><Link className="lp-more" href="/bn/doctor">{lang === "bn" ? "ডাক্তারের পোর্টাল" : "Doctor portal"}</Link></div>
        <figure className="lp-desk"><Image src="/landing/doctor.webp" alt="" width={1200} height={720} /><figcaption>{PRODUCT.doctor[lang]}</figcaption></figure>
      </div>
      <div className="lp-phones">{PRODUCT.shots.map(([id, a, b]) => <figure key={id}><Image src={`/landing/${id}.webp`} alt="" width={480} height={1000} /><figcaption><b>{a[lang]}</b>{b[lang]}</figcaption></figure>)}</div>
    </div>
  ),
  sensor: ({ lang }) => (
    <>
      <h2>{SENSOR.h[lang]}</h2>
      <p className="lp-intro">{SENSOR.p[lang]}</p>
      <div className="lp-split top">
        <div>
          <table className="lp-table num">
            <thead><tr>{SENSOR.th.map((h) => <th key={h.en} scope="col">{h[lang]}</th>)}</tr></thead>
            <tbody>{SENSOR.parts.map(([a, x, y]) => <tr key={a.en}><td>{a[lang]}</td><td>{x ? num(lang, x) : "–"}</td><td>{num(lang, y)}</td></tr>)}</tbody>
            <tfoot><tr><th scope="row">{SENSOR.total[lang]}</th><td>{num(lang, 1512)}</td><td>{num(lang, 2362)}</td></tr></tfoot>
          </table>
          <p className="lp-note">{SENSOR.priceNote[lang]}<Src n={[13]} lang={lang} /></p>
        </div>
        <div>
          <ol className="lp-stages">{SENSOR.stages.map(([a, b]) => <li key={a.en}><b>{a[lang]}</b>{b[lang]}</li>)}</ol>
          <p className="lp-stop">{SENSOR.stop[lang]}</p>
          <div className="lp-next"><h3>{SENSOR.next[lang]}</h3><p>{SENSOR.nextP[lang]}</p><Link href="/bn/probe">{UI.probe[lang]}</Link></div>
        </div>
      </div>
    </>
  ),
  evidence: ({ lang }) => (
    <>
      <h2>{EVIDENCE.h[lang]}</h2>
      <div className="lp-proof">
        <p><b>{num(lang, 97.5)}%</b>{EVIDENCE.a[lang]}</p>
        <p><b>{num(lang, 0.73)}</b>{EVIDENCE.b[lang]}</p>
        <p className="lp-warn">{EVIDENCE.note[lang]}</p>
      </div>
      <div className="lp-status">{EVIDENCE.cols.map(([a, items]) => <div key={a.en}><h3>{a[lang]}</h3><ul>{items.map((x) => <li key={x.en}>{x[lang]}</li>)}</ul></div>)}</div>
    </>
  ),
  local: ({ lang }) => <Rivals data={LOCAL} lang={lang} />,
  global: ({ lang }) => <Rivals data={GLOBAL} lang={lang} />,
  phase1: ({ lang }) => (
    <>
      <h2>{PHASE1.h[lang]}</h2>
      <div className="lp-split top">
        <div>
          <ol className="lp-stages">{PHASE1.steps.map(([a, b]) => <li key={a.en}><b>{a[lang]}</b>{b[lang]}</li>)}</ol>
          <div className="lp-next"><h3>{PHASE1.afterH[lang]}</h3><p>{PHASE1.after[lang]}</p></div>
        </div>
        <div className="lp-paper">
          <h3>{PHASE1.costH[lang]}</h3>
          <Bars rows={PHASE1.costs} lang={lang} />
          <p className="lp-sum">{PHASE1.sum[lang]}</p>
          <p className="lp-note">{PHASE1.note[lang]}<Src n={[12, 13, 14]} lang={lang} /></p>
        </div>
      </div>
    </>
  ),
  funding: ({ lang }) => (
    <>
      <h2>{FUNDING.h[lang]}</h2>
      <div className="lp-split top">
        <div className="lp-paper">
          <h3>{FUNDING.th[lang]}</h3>
          <Bars rows={FUNDING.rows} lang={lang} />
          <p className="lp-sum">{FUNDING.total[lang]}: ৳{num(lang, 143014)}</p>
        </div>
        <div>
          <h3>{FUNDING.grantsH[lang]}</h3>
          <dl className="lp-grants">{FUNDING.grants.map(([a, b, c, src]) => <div key={a.en}><dt>{a[lang]}<Src n={[src]} lang={lang} /></dt><dd><b>{b[lang]}</b>{c[lang]}</dd></div>)}</dl>
          <p className="lp-note">{FUNDING.note[lang]}</p>
        </div>
      </div>
    </>
  ),
  business: ({ lang }) => (
    <>
      <h2>{BUSINESS.h[lang]}</h2>
      <dl className="lp-nums streams">{BUSINESS.streams.map(([n, a, b]) => <div key={a.en}><dt>{n[lang]}</dt><dd><b>{a[lang]}</b>{b[lang]}</dd></div>)}</dl>
      <div className="lp-split top">
        <div>
          <h3>{BUSINESS.unitH[lang]}</h3>
          <ol className="lp-unit">{BUSINESS.unit.map(([a, n], i) => <li key={a.en}><b>{i === 3 ? "= " : n < 0 ? "− " : ""}{num(lang, Math.abs(n))}</b>{a[lang]}</li>)}</ol>
          <p className="lp-strong">{BUSINESS.even[lang]}</p>
          <p>{BUSINESS.trust[lang]}</p>
          <p className="lp-note">{BUSINESS.note[lang]}</p>
        </div>
        <Calculator lang={lang} />
      </div>
    </>
  ),
  scale: ({ lang }) => (
    <>
      <h2>{SCALE.h[lang]}</h2>
      <ol className="lp-road">{SCALE.steps.map(([a, b, c]) => <li key={a.en}><span>{b[lang]}</span><h3>{a[lang]}</h3><p>{c[lang]}</p></li>)}</ol>
      <dl className="lp-why three">{SCALE.proofs.map(([a, b, src]) => <div key={a.en}><dt>{a[lang]}</dt><dd>{b[lang]}<Src n={[src]} lang={lang} /></dd></div>)}</dl>
      <p className="lp-strong">{SCALE.gate[lang]}</p>
    </>
  ),
  safety: ({ lang }) => (
    <>
      <h2>{SAFETY.h[lang]}</h2>
      <div className="lp-safe">
        <div><h3>{SAFETY.routineH[lang]}</h3><dl>{SAFETY.routine.map(([a, b]) => <div key={a.en}><dt>{a[lang]}</dt><dd>{b[lang]}</dd></div>)}</dl></div>
        <div><h3>{SAFETY.guardsH[lang]}</h3><ol>{SAFETY.guards.map(([a, b]) => <li key={a.en}><b>{a[lang]}</b> {b[lang]}</li>)}</ol></div>
        <div>{SAFETY.access.map(([a, b]) => <div key={a.en}><h3>{a[lang]}</h3><p>{b[lang]}</p></div>)}</div>
      </div>
      <p className="lp-note">{SAFETY.law[lang]}<Src n={[27]} lang={lang} /></p>
    </>
  ),
  ask: ({ lang }) => (
    <div className="lp-split">
      <div>
        <h2 className="big">{ASK.h[lang]}</h2>
        <p className="lp-want"><b>{ASK.sum[lang]}</b>{ASK.sumP[lang]}</p>
        <div className="lp-acts"><OpenApp lang={lang} /></div>
      </div>
      <div>
        <dl className="lp-points">{ASK.points.map(([a, b]) => <div key={a.en}><dt>{a[lang]}</dt><dd>{b[lang]}</dd></div>)}</dl>
        <p className="lp-lead">{ASK.want[lang]}</p>
      </div>
    </div>
  ),
  sources: ({ lang }) => (
    <>
      <h2>{SOURCES_H[lang]}</h2>
      <ol className="lp-sources" lang="en">{SOURCES.map((s) => <li key={s.id} id={`src-${s.id}`}><span>[{s.id}]</span>{s.href ? <a href={s.href} target="_blank" rel="noopener noreferrer">{s.text}</a> : s.text}</li>)}</ol>
      <p className="lp-note">{SOURCES_NOTE[lang]}</p>
    </>
  ),
};

/** The investor deck as the front page: arrow keys or a clicker on a computer, plain scrolling on a phone. */
export function Landing() {
  const [lang, setLang] = useState<Lang>("bn");
  const [at, setAt] = useState(0);
  const [list, setList] = useState(false);
  const go = useCallback((i: number) => { setList(false); document.getElementById(SLIDES[Math.max(0, Math.min(SLIDES.length - 1, i))][0])?.scrollIntoView(); }, []);

  useEffect(() => {
    // the slide that covers the middle of the window is the current one
    const seen = new IntersectionObserver((es) => { for (const e of es) if (e.isIntersecting) setAt(SLIDES.findIndex((s) => s[0] === e.target.id)); }, { rootMargin: "-50% 0px -50% 0px" });
    for (const s of SLIDES) seen.observe(document.getElementById(s[0])!);
    return () => seen.disconnect();
  }, []);
  useEffect(() => {
    const key = (e: KeyboardEvent) => {
      if (e.key === "Escape") return setList(false);
      const el = e.target as HTMLElement;
      if (e.altKey || e.ctrlKey || e.metaKey || el.closest("input, textarea, select") || !matchMedia("(min-width: 1001px)").matches) return;
      if (e.key === " " && el.closest("button, a")) return; // space presses the focused button
      const to = ({ ArrowRight: at + 1, ArrowDown: at + 1, PageDown: at + 1, " ": at + (e.shiftKey ? -1 : 1), ArrowLeft: at - 1, ArrowUp: at - 1, PageUp: at - 1, Home: 0, End: SLIDES.length - 1 } as Record<string, number>)[e.key];
      if (to === undefined) return;
      e.preventDefault();
      go(to);
    };
    addEventListener("keydown", key);
    return () => removeEventListener("keydown", key);
  }, [at, go]);

  const n = (i: number) => (lang === "bn" ? bnDigits(i) : String(i));
  return (
    <div className="lp" lang={lang}>
      <main>
        {SLIDES.map(([id, name, tone]) => <section key={id} id={id} aria-label={name[lang]} className={`lp-slide ${tone}`}><div className="lp-in">{BODY[id]({ lang })}</div></section>)}
      </main>
      <nav className="lp-nav" aria-label={UI.list[lang]}>
        <a className="lp-brand" href="#cover">{UI.brand[lang]}</a>
        <button className="lp-where" aria-expanded={list} onClick={() => setList(!list)}><b>{n(at + 1)}/{n(SLIDES.length)}</b> {SLIDES[at][1][lang]}</button>
        <button className="lp-step" aria-label={UI.prev[lang]} disabled={at === 0} onClick={() => go(at - 1)}><svg viewBox="0 0 24 24" aria-hidden><path d="M15 5l-7 7 7 7" /></svg></button>
        <button className="lp-step" aria-label={UI.next[lang]} disabled={at === SLIDES.length - 1} onClick={() => go(at + 1)}><svg viewBox="0 0 24 24" aria-hidden><path d="M9 5l7 7-7 7" /></svg></button>
        <button className="lp-lang" onClick={() => setLang(lang === "bn" ? "en" : "bn")} lang={lang === "bn" ? "en" : "bn"}>{lang === "bn" ? "English" : "বাংলা"}</button>
        <i className="lp-bar" style={{ transform: `scaleX(${(at + 1) / SLIDES.length})` }} />
        {list && <ol className="lp-list">{SLIDES.map(([id, name], i) => <li key={id}><button aria-current={i === at ? "true" : undefined} onClick={() => go(i)}><span>{n(i + 1)}</span>{name[lang]}</button></li>)}</ol>}
      </nav>
    </div>
  );
}
