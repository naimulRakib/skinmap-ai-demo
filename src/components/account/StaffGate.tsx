"use client";

import { useCallback, useEffect, useState, type ReactNode } from "react";
import type { MeResponse, Role } from "@/contracts";
import { AuthForm } from "./AuthForm";

const T = { load: "লোড হচ্ছে…", error: "সার্ভারে পৌঁছানো যায়নি।", retry: "আবার চেষ্টা করুন", other: "এই অ্যাকাউন্ট দিয়ে এই অংশে ঢোকা যায় না।", out: "বের হোন", as: "প্রবেশ করেছেন",
};
const DOOR = {
  doctor: { title: "স্কিনম্যাপ ক্লিনিক", demo: "ডেমো ডাক্তার হিসেবে ঢুকুন", demoNote: "শুধু বানানো রোগী ও ডেমোর তথ্য দেখা যাবে।" },
  expert: { title: "বিশেষজ্ঞ প্রবেশ", demo: "ডেমো বিশেষজ্ঞ হিসেবে ঢুকুন", demoNote: "শুধু আঁকা নমুনা দেখা যাবে, আসল ছবি নয়।" },
};

/** Shows its children only to the given roles. The server checks every request again; this is only the door. */
export function StaffGate({ roles, role, children }: { roles: Role[]; role?: "doctor" | "expert"; children: ReactNode }) {
  const t = T, door = role && DOOR[role];
  const [me, setMe] = useState<MeResponse | "error" | null>(null);
  const load = useCallback(async () => {
    try {
      const r = await fetch("/api/account/me", { cache: "no-store" });
      setMe(r.ok ? ((await r.json()) as MeResponse) : "error");
    } catch {
      setMe("error");
    }
  }, []);
  // eslint-disable-next-line react-hooks/set-state-in-effect
  useEffect(() => { void load(); }, [load]);
  const post = async (path: string, body: object) => { await fetch(`/api/account/${path}`, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(body) }).catch(() => null); await load(); };

  if (!me) return <p className="py-20 text-center text-slate-600">{t.load}</p>;
  if (me === "error") return <p className="py-20 text-center">{t.error} <button onClick={() => void load()} className="underline">{t.retry}</button></p>;
  if (me.user && roles.includes(me.user.role)) return (
    <>
      <p className="mb-4 flex items-center justify-end gap-3 text-sm text-slate-600">{t.as}: {me.user.name} <button onClick={() => void post("logout", {})} className="font-medium text-teal-700 underline">{t.out}</button></p>
      {children}
    </>
  );
  return (
    <div className="mx-auto mt-10 max-w-sm space-y-4 rounded-3xl border border-surface-200 bg-white p-6">
      <h1 className="text-xl font-bold">{door ? door.title : "অ্যাডমিন"}</h1>
      {me.user ? (
        <><p className="text-sm">{t.other}</p><button onClick={() => void post("logout", {})} className="w-full rounded-2xl bg-teal-600 font-semibold text-white">{t.out}</button></>
      ) : (
        <>
          <AuthForm lang="bn" role={role ?? "user"} loginOnly={!role} onDone={load} />
          {me.demo && door && <div className="border-t border-surface-200 pt-3 text-center"><button onClick={() => void post("demo", { role })} className="w-full rounded-2xl border border-teal-600 font-medium text-teal-700">{door.demo}</button><p className="mt-1 text-xs text-slate-600">{door.demoNote}</p></div>}
        </>
      )}
    </div>
  );
}
