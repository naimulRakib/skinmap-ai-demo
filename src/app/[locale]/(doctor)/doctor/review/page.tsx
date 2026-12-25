"use client";

import { useState } from "react";
import { bnDigits as bn } from "@/lib/format-bn";
import { useClinic } from "@/hooks/useClinic";
import type { ReviewView } from "@/server/review/items";

interface Data { needed: number; me: string; canReview: boolean; demo: boolean; items: ReviewView[] }
const STATUS = {
  draft: { label: "খসড়া", cls: "bg-amber-100 text-amber-900" },
  changes: { label: "বদলাতে বলা হয়েছে", cls: "bg-red-100 text-red-800" },
  reviewed: { label: "যাচাই হয়েছে", cls: "bg-teal-100 text-teal-900" },
};

/** Dermatologists approve every product text and decision rule the app uses. An edit in the code reopens the item. */
export default function ReviewPage() {
  const { data, error, reload } = useClinic<Data>("/api/review");
  if (error) return <p>লেখাগুলো আনা যায়নি। <button onClick={() => void reload()} className="underline">আবার চেষ্টা করুন</button></p>;
  if (!data) return <p className="text-[#666666]">তথ্য আসছে…</p>;
  const done = data.items.filter((i) => i.status === "reviewed").length;
  return (
    <div className="space-y-5">
      <div>
        <h1 className="text-2xl font-semibold">পরামর্শ যাচাই</h1>
        <p className="mt-1 max-w-3xl text-sm text-[#555555]">অ্যাপ লেখা নিয়ম থেকে মানুষকে যা যা বলে, তার সবটা এখানে। {bn(data.needed)} জন ডাক্তার অনুমোদন দিলে আর কেউ বদলাতে না বললে তবেই যাচাই হয়েছে ধরা হয়। লেখা বা কোনো সীমা বদলালে আবার খসড়া হয়ে যায়। {bn(data.items.length)}টির মধ্যে {bn(done)}টি যাচাই হয়েছে।</p>
        {data.demo && <p className="mt-2 rounded-lg bg-amber-100 px-3 py-2 text-sm text-amber-900">ডেমো: এই মতামতগুলো কাল্পনিক ডাক্তারের। কোনো আসল চর্মরোগ বিশেষজ্ঞ এখনো অনুমোদন দেননি।</p>}
        {!data.canReview && <p className="mt-2 text-sm text-amber-900">এই অ্যাকাউন্ট পড়তে পারে, অনুমোদন দিতে পারে না। তার জন্য অ্যাডমিনের যাচাই করা ডাক্তারের অ্যাকাউন্ট লাগে।</p>}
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
    if (verdict === "changes" && !comment.trim()) return setMsg("কী বদলাতে হবে লিখুন।");
    const r = await fetch("/api/review", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ itemId: item.id, version: item.version, verdict, comment }) }).catch(() => null);
    setMsg(r?.ok ? "সংরক্ষণ হয়েছে।" : r?.status === 409 ? "আপনি খোলার পর লেখাটি বদলেছে। পাতাটি আবার লোড করে পড়ুন।" : "সংরক্ষণ হয়নি। আবার চেষ্টা করুন।");
    if (r?.ok) await onSaved();
  };
  const s = STATUS[item.status];
  return (
    <section data-item={item.id} data-status={item.status} className="rounded-2xl bg-white p-5 ring-1 ring-black/10">
      <div className="flex flex-wrap items-center gap-3">
        <h2 className="font-semibold">{item.title}</h2>
        <span className={`rounded-full px-2.5 py-0.5 text-xs font-medium ${s.cls}`}>{s.label}</span>
        <span className="text-xs text-[#555555]">{bn(data.needed)}টির মধ্যে {bn(item.approvals)}টি অনুমোদন</span>
      </div>
      <ul className="mt-3 list-disc space-y-1 pl-5 text-sm leading-relaxed">{item.lines.map((l, n) => <li key={n}>{l}</li>)}</ul>
      {item.reviews.length > 0 && <ul className="mt-3 space-y-1 border-t border-black/10 pt-3 text-sm">{item.reviews.map((r) => <li key={r.reviewerId}><b>{r.name}</b> (BMDC {r.license ?? "–"}): {r.verdict === "approved" ? "অনুমোদন দিয়েছেন" : "বদলাতে বলেছেন"}{r.comment && `। ${r.comment}`}</li>)}</ul>}
      {data.canReview && (
        <div className="mt-3 flex flex-wrap items-center gap-2">
          <input aria-label={`${item.title}: মন্তব্য`} value={comment} onChange={(e) => setComment(e.target.value)} maxLength={1000} placeholder="মন্তব্য বা যা বদলাতে হবে" className="min-h-12 min-w-64 flex-1 rounded-lg border border-black/15 px-3 text-sm" />
          <button onClick={() => void send("approved")} className="rounded-lg bg-teal-700 px-4 text-sm font-semibold text-white">অনুমোদন দিন</button>
          <button onClick={() => void send("changes")} className="rounded-lg px-4 text-sm font-medium ring-1 ring-black/20">বদলাতে বলুন</button>
          {msg && <span role="status" className="text-sm">{msg}</span>}
        </div>
      )}
    </section>
  );
}
