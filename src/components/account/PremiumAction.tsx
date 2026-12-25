"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { loadMe } from "@/lib/account-sync";
import { formatBnDate } from "@/lib/format-bn";
import { useAgentStore } from "@/store/agent-store";
import { useAppStore } from "@/store/app-store";
import { useSession } from "@/store/session-store";

const RESULT: Record<string, { ok: boolean; text: string }> = {
  paid: { ok: true, text: "পেমেন্ট হয়েছে। প্রিমিয়াম চালু।" },
  failed: { ok: false, text: "পেমেন্ট হয়নি, প্রিমিয়াম চালু হয়নি। আবার চেষ্টা করতে পারেন।" },
  cancelled: { ok: false, text: "পেমেন্ট বাতিল হয়েছে।" },
  waiting: { ok: true, text: "bKash থেকে এখনো নিশ্চিত হওয়া যায়নি। কয়েক মিনিট পর নিজে থেকেই ঠিক হবে, আবার টাকা দেবেন না।" },
};

/** Buying, extending or (demo personas only) unlocking premium. */
export function PremiumAction({ price }: { price: string }) {
  const { premium, setPremium } = useAgentStore();
  const synthetic = useAppStore((s) => s.profile?.isSynthetic ?? false);
  const me = useSession((s) => s.me);
  const [note, setNote] = useState<{ ok: boolean; text: string } | null>(null);
  const [busy, setBusy] = useState(false);
  const main = "flex w-full items-center justify-center rounded-2xl bg-teal-600 py-3 font-semibold text-white disabled:opacity-60";

  useEffect(() => {
    const p = new URLSearchParams(window.location.search).get("payment");
    if (!p || !RESULT[p]) return;
    window.history.replaceState(null, "", window.location.pathname);
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setNote(RESULT[p]);
    void loadMe();
  }, []);

  const pay = async () => {
    setBusy(true);
    setNote(null);
    try {
      const r = await fetch("/api/payments/bkash/create", { method: "POST" });
      const j = (await r.json()) as { url?: string };
      if (r.ok && j.url) { window.location.assign(j.url); return; }
    } catch { /* below */ }
    setBusy(false);
    setNote({ ok: false, text: "bKash-এ পৌঁছানো যায়নি। টাকা কাটা হয়নি। একটু পর আবার চেষ্টা করুন।" });
  };

  const user = me?.user?.role === "user" ? me.user : null;
  return (
    <div className="space-y-2">
      {note && <p role={note.ok ? "status" : "alert"} className={note.ok ? "rounded-xl bg-teal-50 p-3 text-sm text-teal-900" : "rounded-xl bg-coral-50 p-3 text-sm text-coral-800"}>{note.text}</p>}
      {premium && <Link href="/bn/agent" className={main}>এজেন্ট খুলুন</Link>}
      {synthetic && !user ? (
        <>
          {premium ? <button onClick={() => setPremium(false)} className="w-full text-sm text-slate-600">প্রিমিয়াম বন্ধ করুন</button>
            : <button id="unlock-premium" onClick={() => setPremium(true)} className={main}>ডেমো হিসেবে আনলক করুন</button>}
          <p className="text-center text-xs text-slate-600">এটি ডেমো আনলক, কোনো টাকা কাটা হবে না।</p>
        </>
      ) : !user ? <Link href="/bn/login" className={main}>প্রিমিয়াম নিতে আগে প্রবেশ করুন</Link>
        : (
          <>
            {premium && <p className="text-center text-sm text-slate-700">চলবে {formatBnDate(new Date(user.premiumUntil))} পর্যন্ত</p>}
            {me?.payments ? <button id="pay-bkash" onClick={() => void pay()} disabled={busy} className={main}>{busy ? "bKash খুলছে…" : `${me.paymentsSimulated ? "ডেমো পেমেন্ট: " : ""}bKash দিয়ে ৩০ দিন ${premium ? "বাড়ান" : "নিন"}, ${price} টাকা`}</button>
              : <p className="rounded-xl bg-surface-100 p-3 text-center text-sm text-slate-700">পেমেন্ট এখনো চালু হয়নি।</p>}
            <p className="text-center text-xs text-slate-600">{me?.paymentsSimulated ? "এটি সাজানো পেমেন্ট। আসল bKash খুলবে না, টাকা কাটবে না।" : "একবারের পেমেন্ট, নিজে থেকে আবার কাটে না।"}</p>
          </>
        )}
    </div>
  );
}
