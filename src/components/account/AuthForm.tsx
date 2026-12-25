"use client";

import { useState, type FormEvent } from "react";
import { PASSWORD_MIN } from "@/contracts";

const T = {
  bn: {
    login: "প্রবেশ করুন", register: "অ্যাকাউন্ট খুলুন", apply: "আবেদন করুন", toRegister: "নতুন? অ্যাকাউন্ট খুলুন", toApply: "নতুন? আবেদন করুন", toLogin: "অ্যাকাউন্ট আছে? প্রবেশ করুন",
    id: "ইমেইল বা মোবাইল নম্বর", name: "নাম", pass: "পাসওয়ার্ড", passHint: `কমপক্ষে ${PASSWORD_MIN.toLocaleString("bn-BD")} অক্ষর`, license: "BMDC নিবন্ধন নম্বর",
    agree: "আমার রুটিন, চেক-ইন, মাপ ও স্ক্যানের সংখ্যা এই অ্যাপের সার্ভারে রাখতে সম্মতি দিচ্ছি। যেকোনো সময় মুছতে পারব।", agreeStaff: "রোগী ও ছবির তথ্য গোপন রাখব।",
    pending: "আবেদন জমা হয়েছে। অ্যাডমিন BMDC নম্বর যাচাই করলে প্রবেশ করতে পারবেন।", blocked: "এই অ্যাকাউন্টটি বন্ধ করা আছে।", wait: "একটু অপেক্ষা করুন…",
    wrong: "ইমেইল, নম্বর বা পাসওয়ার্ড ঠিক নয়।", taken: "এই ইমেইল বা নম্বরে আগেই অ্যাকাউন্ট আছে।", bad: "সব ঘর ঠিকমতো পূরণ করুন।", many: "অনেকবার চেষ্টা হয়েছে। দশ মিনিট পর আবার চেষ্টা করুন।", net: "সার্ভারে পৌঁছানো যায়নি। আবার চেষ্টা করুন।",
  },
  en: {
    login: "Sign in", register: "Create account", apply: "Apply for access", toRegister: "New here? Create an account", toApply: "New here? Apply for access", toLogin: "Have an account? Sign in",
    id: "Email or mobile number", name: "Full name", pass: "Password", passHint: `At least ${PASSWORD_MIN} characters`, license: "BMDC registration number",
    agree: "", agreeStaff: "I will keep patient information confidential.",
    pending: "Application received. You can sign in after an admin has checked your BMDC number.", blocked: "This account is blocked.", wait: "Please wait…",
    wrong: "Wrong email, number or password.", taken: "This email or number already has an account.", bad: "Please fill in every field correctly.", many: "Too many attempts. Try again in ten minutes.", net: "Could not reach the server. Try again.",
  },
};

/** Sign in, or register as `role`. Doctors and experts apply and wait for an admin. */
export function AuthForm({ lang, role, onDone, loginOnly = false }: { lang: "bn" | "en"; role: "user" | "doctor" | "expert"; onDone: () => void | Promise<void>; loginOnly?: boolean }) {
  const t = T[lang], staff = role !== "user";
  const [mode, setMode] = useState<"login" | "register">("login");
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const [busy, setBusy] = useState(false);

  const submit = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const f = new FormData(e.currentTarget), s = (k: string) => String(f.get(k) ?? "");
    const body = mode === "login" ? { login: s("login"), password: s("password") }
      : { login: s("login"), password: s("password"), name: s("name"), role, agreed: f.get("agreed") === "on", ...(staff && { license: s("license") }) };
    setBusy(true);
    setMsg(null);
    try {
      const r = await fetch(`/api/account/${mode}`, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(body) });
      const j = (await r.json().catch(() => ({}))) as { pending?: boolean; error?: string };
      if (r.ok && !j.pending) return await onDone();
      if (r.ok) { setMode("login"); setMsg({ ok: true, text: t.pending }); return; }
      setMsg({ ok: j.error === "pending", text: ({ wrong: t.wrong, taken: t.taken, bad_request: t.bad, rate_limited: t.many, pending: t.pending, blocked: t.blocked } as Record<string, string>)[j.error ?? ""] ?? t.net });
    } catch {
      setMsg({ ok: false, text: t.net });
    } finally {
      setBusy(false);
    }
  };
  const input = "mt-1 block min-h-12 w-full rounded-xl border border-surface-200 bg-white px-3 text-base text-navy-950";
  const label = "block text-sm text-slate-700";
  return (
    <form onSubmit={submit} className="space-y-4">
      {mode === "register" && <label className={label}>{t.name}<input name="name" required minLength={2} maxLength={60} autoComplete="name" className={input} /></label>}
      <label className={label}>{t.id}<input name="login" required maxLength={140} autoComplete="username" autoCapitalize="none" className={input} /></label>
      {mode === "register" && staff && <label className={label}>{t.license}<input name="license" required minLength={3} maxLength={40} className={input} /></label>}
      <label className={label}>{t.pass}<input name="password" type="password" required minLength={mode === "register" ? PASSWORD_MIN : 1} maxLength={200} autoComplete={mode === "register" ? "new-password" : "current-password"} className={input} />
        {mode === "register" && <span className="mt-1 block text-xs text-slate-600">{t.passHint}</span>}
      </label>
      {mode === "register" && (
        <label className="flex items-start gap-3 text-sm leading-relaxed text-slate-700"><input name="agreed" type="checkbox" required className="mt-1 h-5 w-5 shrink-0 accent-teal-600" /> {staff ? t.agreeStaff : t.agree}</label>
      )}
      {msg && <p role={msg.ok ? "status" : "alert"} className={msg.ok ? "text-sm text-teal-800" : "text-sm text-coral-dark"}>{msg.text}</p>}
      <button disabled={busy} className="w-full rounded-2xl bg-teal-600 font-semibold text-white disabled:opacity-60">{busy ? t.wait : mode === "login" ? t.login : staff ? t.apply : t.register}</button>
      {!loginOnly && <button type="button" onClick={() => { setMode(mode === "login" ? "register" : "login"); setMsg(null); }} className="w-full text-sm font-medium text-teal-700">{mode === "register" ? t.toLogin : staff ? t.toApply : t.toRegister}</button>}
    </form>
  );
}
