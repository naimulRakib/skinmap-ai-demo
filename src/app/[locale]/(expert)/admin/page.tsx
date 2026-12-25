"use client";

import { useCallback, useEffect, useState, type FormEvent } from "react";
import { StaffGate } from "@/components/account/StaffGate";
import { formatBnDate } from "@/lib/format-bn";

interface U { id: string; login: string; name: string; role: string; status: "active" | "pending" | "blocked"; license: string | null; premiumUntil: number }
interface Data { users: U[]; counts?: { users: number; devices: number; paid: number; unclear: number } }
const ROLE: Record<string, string> = { user: "ব্যবহারকারী", doctor: "ডাক্তার", expert: "লেবেলিং বিশেষজ্ঞ", admin: "অ্যাডমিন" };
const STATUS = { active: "চালু", pending: "যাচাই বাকি", blocked: "বন্ধ" };
const bn = (n: number) => n.toLocaleString("bn-BD");

export default function AdminPage() {
  return <StaffGate lang="bn" roles={["admin"]}><Admin /></StaffGate>;
}

function Admin() {
  const [data, setData] = useState<Data | null>(null);
  const [search, setSearch] = useState<string | null>(null);
  const [note, setNote] = useState<string | null>(null);
  const load = useCallback(async () => {
    const r = await fetch(`/api/admin/users${search ? `?login=${encodeURIComponent(search)}` : ""}`, { cache: "no-store" }).catch(() => null);
    if (r?.ok) setData((await r.json()) as Data); else setNote("তালিকা আনা যায়নি। পাতাটি আবার লোড করুন।");
  }, [search]);
  // eslint-disable-next-line react-hooks/set-state-in-effect
  useEffect(() => { void load(); }, [load]);

  const act = async (u: U, action: string, extra: object = {}, ask?: string) => {
    if (ask && !confirm(ask)) return;
    const r = await fetch("/api/admin/users", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ id: u.id, action, ...extra }) }).catch(() => null);
    const j = (await r?.json().catch(() => null)) as { password?: string } | null;
    setNote(!r?.ok ? "কাজটি হয়নি। আবার চেষ্টা করুন।" : j?.password ? `${u.name}-এর নতুন পাসওয়ার্ড: ${j.password} (একবারই দেখানো হচ্ছে)` : `${u.name}: হয়েছে।`);
    await load();
  };
  const btn = "rounded-xl px-3 text-sm font-medium";
  return (
    <div className="space-y-5">
      <h1 className="font-display text-2xl font-bold">অ্যাডমিন</h1>
      {data?.counts && <p className="text-sm text-slate-700">ব্যবহারকারী {bn(data.counts.users)} · রিমাইন্ডার চালু ডিভাইস {bn(data.counts.devices)} · সফল পেমেন্ট {bn(data.counts.paid)}{data.counts.unclear > 0 && <b className="text-coral-700"> · নিশ্চিত না হওয়া পেমেন্ট {bn(data.counts.unclear)}, bKash প্যানেলে দেখুন</b>}</p>}
      <form onSubmit={(e: FormEvent<HTMLFormElement>) => { e.preventDefault(); setSearch(String(new FormData(e.currentTarget).get("q") ?? "").trim() || null); }} className="flex max-w-lg gap-2">
        <input name="q" aria-label="ইমেইল বা নম্বর দিয়ে খুঁজুন" placeholder="পুরো ইমেইল বা নম্বর" className="min-w-0 flex-1 rounded-xl border border-surface-200 bg-white px-3" />
        <button className={`${btn} bg-navy-950 text-white`}>খুঁজুন</button>
      </form>
      {note && <p role="status" className="rounded-xl bg-amber-50 p-3 text-sm text-amber-900">{note}</p>}
      {data && !data.users.length && <p className="text-sm text-slate-600">{search ? "কাউকে পাওয়া যায়নি।" : "এখনো কোনো আবেদন নেই।"}</p>}
      <ul className="space-y-2">
        {data?.users.map((u) => (
          <li key={u.id} data-login={u.login} className="flex flex-wrap items-center gap-x-4 gap-y-1 rounded-2xl border border-surface-200 bg-white p-4 text-sm">
            <div className="min-w-60 flex-1">
              <p className="font-semibold">{u.name} <span className="font-normal text-slate-600">{ROLE[u.role]} · {STATUS[u.status]}</span></p>
              <p className="text-slate-600">{u.login}{u.license && ` · BMDC ${u.license}`}{u.premiumUntil > 0 && ` · প্রিমিয়াম ${formatBnDate(new Date(u.premiumUntil))} পর্যন্ত`}</p>
            </div>
            {u.status !== "active" && <button onClick={() => void act(u, "approve", {}, u.license ? `BMDC ওয়েবসাইটে ${u.license} নম্বরটি ${u.name}-এর নামে আছে দেখেছেন?` : undefined)} className={`${btn} bg-teal-600 text-white`}>অনুমোদন</button>}
            {u.role === "user" && <button onClick={() => void act(u, "premium", { days: 30 }, `${u.name}-কে ৩০ দিনের প্রিমিয়াম দেবেন?`)} className={`${btn} bg-surface-100`}>৩০ দিন প্রিমিয়াম</button>}
            <button onClick={() => void act(u, "reset-password", {}, "তিনিই চাইছেন, এটা নিশ্চিত? সব ডিভাইস থেকে বের হয়ে যাবেন।")} className={`${btn} bg-surface-100`}>নতুন পাসওয়ার্ড</button>
            {u.status !== "blocked" && <button onClick={() => void act(u, "block", {}, `${u.name}-এর অ্যাকাউন্ট বন্ধ করবেন?`)} className={`${btn} text-coral-700`}>বন্ধ করুন</button>}
          </li>
        ))}
      </ul>
    </div>
  );
}
