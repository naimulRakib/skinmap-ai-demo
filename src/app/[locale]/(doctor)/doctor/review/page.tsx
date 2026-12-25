"use client";

import { useState } from "react";
import { useClinic } from "@/hooks/useClinic";
import type { ReviewView } from "@/server/review/items";

interface Data { needed: number; me: string; canReview: boolean; items: ReviewView[] }
const STATUS = {
  draft: { label: "Draft", cls: "bg-amber-100 text-amber-900" },
  changes: { label: "Change requested", cls: "bg-red-100 text-red-800" },
  reviewed: { label: "Reviewed", cls: "bg-teal-100 text-teal-900" },
};

/** Dermatologists approve every product text and decision rule the app uses. An edit in the code reopens the item. */
export default function ReviewPage() {
  const { data, error, reload } = useClinic<Data>("/api/review");
  if (error) return <p>Could not load the content. <button onClick={() => void reload()} className="underline">Try again</button></p>;
  if (!data) return <p className="text-[#666666]">Loading…</p>;
  const done = data.items.filter((i) => i.status === "reviewed").length;
  return (
    <div className="space-y-5">
      <div>
        <h1 className="text-2xl font-semibold">Content review</h1>
        <p className="mt-1 max-w-3xl text-sm text-[#555555]">Everything the app tells people by fixed rules. An item counts as reviewed after {data.needed} doctors approve it and nobody asks for a change. If the text or a threshold changes, it goes back to draft. {done} of {data.items.length} reviewed.</p>
        {!data.canReview && <p className="mt-2 text-sm text-amber-900">This account can read but not approve. Approving needs a doctor account checked by the admin.</p>}
      </div>
      {data.items.map((i) => <Item key={`${i.id}@${i.version}`} item={i} data={data} onSaved={reload} />)}
    </div>
  );
}

function Item({ item, data, onSaved }: { item: ReviewView; data: Data; onSaved: () => Promise<void> }) {
  const mine = item.reviews.find((r) => r.reviewerId === data.me);
  const [comment, setComment] = useState(mine?.comment ?? "");
  const [msg, setMsg] = useState<string | null>(null);
  const send = async (verdict: "approved" | "changes") => {
    if (verdict === "changes" && !comment.trim()) return setMsg("Write what should change.");
    const r = await fetch("/api/review", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ itemId: item.id, version: item.version, verdict, comment }) }).catch(() => null);
    setMsg(r?.ok ? "Saved." : r?.status === 409 ? "The content changed since you opened it. Reload the page and read it again." : "Not saved. Try again.");
    if (r?.ok) await onSaved();
  };
  const s = STATUS[item.status];
  return (
    <section data-item={item.id} data-status={item.status} className="rounded-2xl bg-white p-5 ring-1 ring-black/10">
      <div className="flex flex-wrap items-center gap-3">
        <h2 className="font-semibold">{item.titleEn}</h2>
        <span className={`rounded-full px-2.5 py-0.5 text-xs font-medium ${s.cls}`}>{s.label}</span>
        <span className="text-xs text-[#555555]">{item.approvals} of {data.needed} approvals</span>
      </div>
      <ul className="mt-3 list-disc space-y-1 pl-5 text-sm leading-relaxed">{item.lines.map((l, n) => <li key={n}>{l}</li>)}</ul>
      {item.reviews.length > 0 && <ul className="mt-3 space-y-1 border-t border-black/10 pt-3 text-sm">{item.reviews.map((r) => <li key={r.reviewerId}><b>{r.name}</b> (BMDC {r.license ?? "–"}): {r.verdict === "approved" ? "approved" : "asks for a change"}{r.comment && `. ${r.comment}`}</li>)}</ul>}
      {data.canReview && (
        <div className="mt-3 flex flex-wrap items-center gap-2">
          <input aria-label={`Comment on ${item.titleEn}`} value={comment} onChange={(e) => setComment(e.target.value)} maxLength={1000} placeholder="Comment or requested change" className="min-h-12 min-w-64 flex-1 rounded-lg border border-black/15 px-3 text-sm" />
          <button onClick={() => void send("approved")} className="rounded-lg bg-teal-700 px-4 text-sm font-semibold text-white">Approve</button>
          <button onClick={() => void send("changes")} className="rounded-lg px-4 text-sm font-medium ring-1 ring-black/20">Request change</button>
          {msg && <span role="status" className="text-sm">{msg}</span>}
        </div>
      )}
    </section>
  );
}
