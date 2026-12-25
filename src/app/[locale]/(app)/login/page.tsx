"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { AuthForm } from "@/components/account/AuthForm";
import { hasOwnProfile, loadMe, syncAccount, useSync } from "@/lib/account-sync";

export default function LoginPage() {
  const router = useRouter();
  const [failed, setFailed] = useState(false);

  const done = async () => {
    const me = await loadMe();
    if (!me?.user) return setFailed(true);
    if (me.user.role !== "user") return router.push(me.user.role === "doctor" ? "/bn/doctor" : me.user.role === "expert" ? "/bn/label" : "/bn/admin");
    const replaces = me.rev > 0 && hasOwnProfile() && useSync.getState().userId !== me.user.id;
    if (replaces && !confirm("এই অ্যাকাউন্টে আগের তথ্য আছে। চালিয়ে গেলে এই ডিভাইসে এখন যা আছে তা মুছে অ্যাকাউন্টের তথ্য আসবে।")) {
      await fetch("/api/account/logout", { method: "POST", headers: { "content-type": "application/json" }, body: "{}" }).catch(() => null); // only the session: the device keeps its data
      await loadMe();
      return;
    }
    await syncAccount(me);
    router.push(hasOwnProfile() ? "/bn/home" : "/bn/onboarding");
  };

  return (
    <div className="p-6 pt-12">
      <h1 className="font-display text-2xl font-bold text-navy-950">আপনার অ্যাকাউন্ট</h1>
      <p className="mb-6 mt-1 text-sm leading-relaxed text-slate-600">ফোন বদলালেও তথ্য থাকবে, অ্যাপ বন্ধ থাকলেও রিমাইন্ডার আসবে, আর ডাক্তারের সাথে শেয়ার করা যাবে।</p>
      <AuthForm lang="bn" role="user" onDone={done} />
      {failed && <p role="alert" className="mt-3 text-sm text-coral-dark">প্রবেশ করা যায়নি। আবার চেষ্টা করুন।</p>}
      <button onClick={() => router.back()} className="mt-2 w-full text-sm text-slate-600">ফিরে যান</button>
    </div>
  );
}
