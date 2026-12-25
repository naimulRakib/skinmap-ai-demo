"use client";

import { useState, type FormEvent } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { withdrawPhoto } from "@/adapters/vision/cloud";
import { PASSWORD_MIN } from "@/contracts";
import { forgetDevice, push, signOut, useSync } from "@/lib/account-sync";
import { formatBnDate } from "@/lib/format-bn";
import { unsubscribePush } from "@/lib/notify";
import { useAgentStore } from "@/store/agent-store";
import { useSession } from "@/store/session-store";

const input = "mt-1 block min-h-12 w-full rounded-xl border border-surface-200 bg-white px-3 text-base text-navy-950";
const card = "rounded-2xl border border-surface-200 bg-white p-5";
const send = (method: string, path: string, body: object) =>
  fetch(`/api/account${path}`, { method, headers: { "content-type": "application/json" }, body: JSON.stringify(body) }).then((r) => r.status, () => 0);

export default function AccountPage() {
  const router = useRouter();
  const user = useSession((s) => s.me?.user ?? null);
  const { userId, dirty, status } = useSync();
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const [busy, setBusy] = useState(false);
  const premium = useAgentStore((s) => s.premium);

  if (!user || user.role !== "user") return (
    <div className="p-6">
      <h1 className="mb-3 font-display text-2xl font-bold text-navy-950">অ্যাকাউন্ট</h1>
      <p className="mb-5 text-sm leading-relaxed text-slate-700">{userId ? "আপনার প্রবেশের সময় শেষ, বা ইন্টারনেট নেই। তথ্য এই ডিভাইসে আছে। সার্ভারে রাখতে আবার প্রবেশ করুন।" : user ? "আপনি পেশাজীবী অ্যাকাউন্টে আছেন। নিজের ত্বকের তথ্যের জন্য আলাদা অ্যাকাউন্ট লাগবে।" : "এখন আপনার তথ্য শুধু এই ডিভাইসে আছে। ফোন হারালে তা ফেরত আসবে না।"}</p>
      <Link href="/bn/login" className="flex items-center justify-center rounded-2xl bg-teal-600 font-semibold text-white">প্রবেশ করুন বা অ্যাকাউন্ট খুলুন</Link>
    </div>
  );

  const out = async () => {
    setBusy(true);
    if (!(await signOut())) {
      setBusy(false);
      if (!confirm("শেষ পরিবর্তনগুলো সার্ভারে রাখা যায়নি। তবুও বের হলে সেগুলো হারিয়ে যাবে। বের হবেন?")) return;
      if (!(await signOut(true))) return setMsg({ ok: false, text: "সার্ভারে পৌঁছানো যায়নি, তাই বের হওয়া গেল না।" });
    }
    router.push("/bn/onboarding");
  };
  const changePassword = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const form = e.currentTarget, f = new FormData(form);
    const s = await send("POST", "/password", { current: f.get("current"), next: f.get("next") });
    if (s === 200) form.reset();
    setMsg(s === 200 ? { ok: true, text: "পাসওয়ার্ড বদলেছে। অন্য সব ডিভাইস থেকে বের করে দেওয়া হয়েছে।" } : { ok: false, text: s === 401 ? "এখনকার পাসওয়ার্ড ঠিক নয়।" : "বদলানো যায়নি। আবার চেষ্টা করুন।" });
  };
  const remove = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const password = new FormData(e.currentTarget).get("password");
    if (!confirm("অ্যাকাউন্ট ও সব তথ্য স্থায়ীভাবে মুছে যাবে, ডাক্তারের কাছে থাকা কপিও। এটি ফেরানো যায় না। মুছবেন?")) return;
    setBusy(true);
    // photos first: only this data can still prove they are yours
    for (const c of useAgentStore.getState().contributions) {
      if (!(await withdrawPhoto(c.id, c.token))) { setBusy(false); return setMsg({ ok: false, text: "আপনার দেওয়া একটি ছবি মোছা যায়নি, তাই অ্যাকাউন্ট মোছা হয়নি। আবার চেষ্টা করুন।" }); }
      useAgentStore.getState().removeContribution(c.id);
    }
    const s = await send("DELETE", "", { password });
    setBusy(false);
    if (s !== 200) return setMsg({ ok: false, text: s === 401 ? "পাসওয়ার্ড ঠিক নয়। কিছু মোছা হয়নি।" : "মোছা যায়নি। আবার চেষ্টা করুন।" });
    await unsubscribePush();
    await forgetDevice();
    router.push("/bn/onboarding");
  };

  return (
    <div className="space-y-4 p-6 pb-28">
      <h1 className="font-display text-2xl font-bold text-navy-950">অ্যাকাউন্ট</h1>
      {msg && <p role={msg.ok ? "status" : "alert"} className={msg.ok ? "rounded-xl bg-teal-50 p-3 text-sm text-teal-900" : "rounded-xl bg-coral-50 p-3 text-sm text-coral-800"}>{msg.text}</p>}
      <section className={card}>
        <p className="font-semibold text-navy-950">{user.name}</p>
        <p className="text-sm text-slate-600">{user.login}</p>
        <p className="mt-2 text-sm text-slate-700">{premium ? `প্রিমিয়াম চলবে ${formatBnDate(new Date(user.premiumUntil))} পর্যন্ত` : "ফ্রি অ্যাকাউন্ট"} · <Link href="/bn/premium" className="font-medium text-teal-700 underline">প্রিমিয়াম</Link></p>
        <p id="sync-status" data-saved={!dirty && status === "idle"} className="mt-2 text-sm text-slate-700">{status === "error" ? <>সর্বশেষ তথ্য সার্ভারে রাখা যায়নি। <button onClick={() => void push()} className="font-medium text-teal-700 underline">আবার চেষ্টা করুন</button></> : dirty || status === "saving" ? "সার্ভারে রাখা হচ্ছে…" : "সব তথ্য সার্ভারে রাখা আছে"}</p>
        <button onClick={() => void out()} disabled={busy} className="mt-3 w-full rounded-xl bg-surface-100 text-sm font-medium text-navy-950">এই ডিভাইস থেকে বের হোন</button>
      </section>
      <form onSubmit={changePassword} className={`${card} space-y-3`}>
        <h2 className="font-semibold text-navy-950">পাসওয়ার্ড বদলান</h2>
        <label className="block text-sm text-slate-700">এখনকার পাসওয়ার্ড<input name="current" type="password" required autoComplete="current-password" className={input} /></label>
        <label className="block text-sm text-slate-700">নতুন পাসওয়ার্ড (কমপক্ষে {PASSWORD_MIN.toLocaleString("bn-BD")} অক্ষর)<input name="next" type="password" required minLength={PASSWORD_MIN} autoComplete="new-password" className={input} /></label>
        <button className="w-full rounded-xl bg-navy-950 text-sm font-semibold text-white">বদলান</button>
      </form>
      <form id="delete" onSubmit={remove} className={`${card} space-y-3`}>
        <h2 className="font-semibold text-coral-700">অ্যাকাউন্ট মুছুন</h2>
        <p className="text-sm leading-relaxed text-slate-700">সার্ভার, ডাক্তার ও এই ডিভাইস থেকে আপনার সব তথ্য এবং এআই শেখাতে দেওয়া ছবি মুছে যাবে। বাকি প্রিমিয়ামের টাকা ফেরত হয় না। হিসাবের জন্য পেমেন্টের রেকর্ড নাম ছাড়া থাকবে।</p>
        <label className="block text-sm text-slate-700">পাসওয়ার্ড<input name="password" type="password" required autoComplete="current-password" className={input} /></label>
        <button disabled={busy} className="w-full rounded-xl bg-coral-600 text-sm font-semibold text-white disabled:opacity-60">সব মুছুন</button>
      </form>
    </div>
  );
}
