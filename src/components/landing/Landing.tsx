"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { bnDigits } from "@/lib/format-bn";
import mesh from "./face-mesh.json";
import { BKASH_CUSTOMERS, C, PRICE_BDT, SOURCES, type Lang } from "./copy";
import { OpenApp } from "./OpenApp";
import "./landing.css";

const Src = ({ n }: { n: number[] }) => <sup>{n.map((i) => <a key={i} href={`#src-${i}`} aria-label={`তথ্যসূত্র ${bnDigits(i)}`}>[{bnDigits(i)}]</a>)}</sup>;

/** The lit area is the statistic: 5.8% or 43.8% of the face. */
function Face({ lang }: { lang: Lang }) {
  const [world, setWorld] = useState(true);
  // opens on the people, then shrinks once to what the AI was shown
  useEffect(() => { const id = setTimeout(() => setWorld(false), 1400); return () => clearTimeout(id); }, []);
  const pct = new Intl.NumberFormat(lang === "bn" ? "bn-BD" : "en", { minimumFractionDigits: 1 });
  return (
    <div className="lp-face">
      <svg viewBox="30 -8 940 1016" role="img" aria-label={C.meshAlt[lang]}>
        {mesh.people.map((d, i) => <path key={i} d={d} className="people" style={{ opacity: world ? 1 : 0, transitionDelay: `${(world ? i : mesh.people.length - i) * 28}ms` }} />)}
        <path d={mesh.seen} className="seen" />
        <path d={mesh.wire} className="wire" />
      </svg>
      <p className="lp-ask">{C.meshAsk[lang]}<Src n={[1]} /></p>
      <div className="lp-pick">
        <button aria-pressed={!world} onClick={() => setWorld(false)}><b>{pct.format(5.8)}%</b>{C.meshAi[lang]}</button>
        <button aria-pressed={world} onClick={() => setWorld(true)}><b>{pct.format(43.8)}%</b>{C.meshWorld[lang]}</button>
      </div>
    </div>
  );
}

const COLS = 40;
const DOTS = Array.from({ length: 895 }, (_, i) => i);
const dot = (i: number) => `M${(i % COLS) * 15 + 7} ${Math.floor(i / COLS) * 15 + 2}a5 5 0 1 0 .01 0z`;
const [HARMED, USERS, REST] = [DOTS.slice(0, 118), DOTS.slice(118, 129), DOTS.slice(129)].map((g) => g.map(dot).join(""));

function Calculator({ lang }: { lang: Lang }) {
  const [users, setUsers] = useState(20_000);
  const f = new Intl.NumberFormat(lang === "bn" ? "bn-BD" : "en-IN");
  const share = new Intl.NumberFormat(lang === "bn" ? "bn-BD" : "en", { maximumFractionDigits: 3 }).format((users / BKASH_CUSTOMERS) * 100);
  return (
    <div className="lp-calc">
      <label htmlFor="lp-users">{C.calcLabel[lang]}</label>
      <input id="lp-users" type="range" min={1000} max={100_000} step={1000} value={users} onChange={(e) => setUsers(+e.target.value)} />
      <output htmlFor="lp-users">
        <span className="big">{f.format(users)}</span>
        <span className="sub block">{lang === "bn" ? `${C.calcShare.bn} ${share}%` : `${share}% ${C.calcShare.en}`}<Src n={[3]} /></span>
        <span className="mt-4 block">{C.calcOut[lang]}</span>
        <span className="big">৳{f.format(users * PRICE_BDT)}</span>
      </output>
      <p className="sub mt-3">{C.calcNote[lang]}</p>
    </div>
  );
}

export function Landing() {
  const [lang, setLang] = useState<Lang>("bn");
  const list = (items: Record<Lang, string>[]) => <ul>{items.map((x) => <li key={x.en}>{x[lang]}</li>)}</ul>;
  return (
    <div className="lp" lang={lang}>
      <header className="lp-hero">
        <nav className="lp-wrap lp-bar">
          <span className="lp-brand">{C.brand[lang]}</span>
          {C.nav.map(([href, label]) => <a key={href} href={href}>{label[lang]}</a>)}
          <button className="lp-lang" onClick={() => setLang(lang === "bn" ? "en" : "bn")} lang={lang === "bn" ? "en" : "bn"}>{lang === "bn" ? "English" : "বাংলা"}</button>
        </nav>
        <div className="lp-wrap lp-open">
          <div>
            <h1>{C.h1[lang]}</h1>
            <p className="lp-lead">{C.lead[lang]}</p>
            <div className="lp-acts"><OpenApp lang={lang} /><Link className="lp-more" href="/bn/probe">{C.toProbe[lang]}</Link></div>
          </div>
          <Face lang={lang} />
        </div>
      </header>

      <main>
        <section id="problem" className="lp-sec">
          <div className="lp-wrap">
            <h2>{C.problemH[lang]}</h2>
            <p className="lp-intro">{C.problemP[lang]}<Src n={[2]} /></p>
            <div className="lp-two">
              <svg viewBox={`0 0 ${COLS * 15} ${Math.ceil(895 / COLS) * 15}`} aria-hidden>
                <path d={REST} fill="#d5dcdb" /><path d={USERS} fill="#f2b01e" /><path d={HARMED} fill="#a8281e" />
              </svg>
              <dl className="lp-facts">
                {C.problemFacts.map(([a, b], i) => <div key={i}><dt>{i < 2 && <i style={{ background: i ? "#a8281e" : "linear-gradient(90deg,#a8281e 50%,#f2b01e 50%)" }} />}{a[lang]}</dt><dd>{b[lang]}</dd></div>)}
              </dl>
            </div>
            <p className="lp-answer">{C.problemAnswer[lang]}</p>
          </div>
        </section>

        <section id="how" className="lp-sec lp-mist">
          <div className="lp-wrap">
            <h2>{C.howH[lang]}</h2>
            <p className="lp-intro">{C.howP[lang]}</p>
            <div className="lp-flow">{C.flow.map((s) => <div key={s.h.en}><h3>{s.h[lang]}</h3>{list(s.items)}</div>)}</div>
            <div className="lp-new">
              <div>
                <h3>{C.newH[lang]}</h3>
                <dl>{C.news.map(([a, b]) => <div key={a.en}><dt>{a[lang]}</dt><dd>{b[lang]}</dd></div>)}</dl>
                <Link className="lp-link" href="/bn/probe">{C.toProbe[lang]}</Link>
              </div>
              <div className="lp-proof">
                <h3>{C.proofH[lang]}</h3>
                {C.proof.map(([a, b]) => <p key={a.en}><b>{a[lang]}</b>{b[lang]}</p>)}
                <p className="lp-note">{C.proofNote[lang]}</p>
              </div>
            </div>
          </div>
        </section>

        <section id="business" className="lp-sec">
          <div className="lp-wrap">
            <h2>{C.bizH[lang]}</h2>
            <p className="lp-intro">{C.bizP[lang]}</p>
            <div className="lp-biz">
              <table>
                <thead><tr>{[C.thWho, C.thPays, C.thGets, C.thState].map((h) => <th key={h.en} scope="col">{h[lang]}</th>)}</tr></thead>
                <tbody>{C.streams.map((s) => <tr key={s.who.en}><td>{s.who[lang]}</td><td>{s.pays[lang]}</td><td>{s.gets[lang]}</td><td>{s.state[lang]}</td></tr>)}</tbody>
              </table>
              <Calculator lang={lang} />
            </div>
            <div className="lp-steps">
              {C.market.map(([a, b], i) => <div key={a.en}><h3>{a[lang]}</h3><p>{b[lang]}{i > 0 && <Src n={i === 1 ? [3, 5, 6] : [4]} />}</p></div>)}
            </div>
            <p className="lp-note mt-10 max-w-[78ch]">{C.scale[lang]}</p>
          </div>
        </section>

        <section id="trial" className="lp-sec lp-trial">
          <div className="lp-wrap">
            <h2>{C.trialH[lang]}</h2>
            <p className="lp-intro">{C.trialP[lang]}</p>
            <ol style={{ "--digits": lang === "bn" ? "bengali" : "decimal" } as React.CSSProperties}>
              {C.trial.map((s) => <li key={s.h.en}><h3>{s.h[lang]}</h3><b>{s.n[lang]}</b><p>{s.q[lang]}</p><p>{s.goal[lang]}</p></li>)}
            </ol>
            <p className="lp-note">{C.trialNote[lang]}<Src n={[7, 8]} /></p>
          </div>
        </section>

        <section id="safety" className="lp-sec">
          <div className="lp-wrap">
            <h2>{C.safeH[lang]}</h2>
            <p className="lp-intro">{C.safeP[lang]}</p>
            <div className="lp-status">{C.status.map((s) => <div key={s.h.en}><h3>{s.h[lang]}</h3>{list(s.items)}</div>)}</div>
            <div className="lp-guard"><h3>{C.guardH[lang]}</h3>{list(C.guards)}</div>
          </div>
        </section>
      </main>

      <footer className="lp-end">
        <div className="lp-wrap">
          <div className="row"><p>{C.disclaimer[lang]}</p><OpenApp lang={lang} /></div>
          <h3>{C.sources[lang]}</h3>
          <ol style={{ listStyleType: lang === "bn" ? "bengali" : "decimal" }}>{SOURCES.map((s) => <li key={s.id} id={`src-${s.id}`}><a href={s.href} target="_blank" rel="noopener noreferrer">{s.text[lang]}</a></li>)}</ol>
        </div>
      </footer>
    </div>
  );
}
