"use client";

import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { ProfileForm } from "@/components/account/ProfileForm";
import { clearDailyLogs } from "@/lib/clear-local";
import { profileFromDraft, type ProfileDraft } from "@/lib/profile-options";
import { repository } from "@/adapters/store/repository";
import { useAppStore } from "@/store/app-store";
import { useDemoStore } from "@/store/demo-store";
import { useSession } from "@/store/session-store";
import { StartButton } from "./StartButton";

export default function OnboardingPage() {
  const router = useRouter();
  const me = useSession((s) => s.me);
  const [form, setForm] = useState(false);
  const [adult, setAdult] = useState(false);
  const signedIn = me?.user?.role === "user";

  const save = async (d: ProfileDraft) => {
    useDemoStore.getState().resetDemo(); // no demo day offset on real data
    if (useAppStore.getState().profile?.isSynthetic) clearDailyLogs();
    const profile = profileFromDraft(d, null), now = new Date();
    useAppStore.setState({ profile, isOnboarded: true, hasImageConsent: false, consent: { id: `consent-${profile.id}`, profileId: profile.id, coreUse: true, imageAnalysis: false, expertShare: false, updatedAt: now } });
    await repository.loadOwn(profile);
    router.push("/bn/home");
  };

  if (form || signedIn) return (
    <div className="p-6 pt-10">
      <h1 className="font-display text-2xl font-bold text-navy-950">আপনার ত্বক সম্পর্কে বলুন</h1>
      <p className="mb-6 mt-1 text-sm text-slate-600">এই উত্তরগুলো থেকে আপনার প্রথম রুটিন তৈরি হবে। পরে বদলানো যাবে।</p>
      {adult ? <ProfileForm submitLabel="আমার রুটিন তৈরি করুন" onSubmit={save} /> : (
        <div className="rounded-2xl border border-surface-200 bg-white p-5">
          <p className="font-semibold text-navy-950">আপনার বয়স কি ১৮ বছর বা তার বেশি?</p>
          <p className="mt-1 text-sm leading-relaxed text-slate-600">স্কিনম্যাপ এখন শুধু প্রাপ্তবয়স্কদের জন্য। বয়স কম হলে বাবা-মায়ের সঙ্গে ডাক্তারের কাছে যান।</p>
          <div className="mt-4 flex gap-2">
            <Link href="/bn" className="flex flex-1 items-center justify-center rounded-xl bg-surface-100 text-sm text-slate-700">না</Link>
            <button id="adult-yes" onClick={() => setAdult(true)} className="flex-1 rounded-xl bg-teal-600 text-sm font-semibold text-white">হ্যাঁ, ১৮ বা বেশি</button>
          </div>
        </div>
      )}
    </div>
  );
  return (
    <div className="navy-hero flex min-h-screen flex-col items-center justify-center p-6 text-center">
      <div className="mx-auto mb-4 flex h-20 w-20 items-center justify-center rounded-[28px] bg-linear-to-br from-teal-400 to-teal-600 shadow-teal"><span className="text-3xl">🌿</span></div>
      <h1 className="mb-2 font-display text-3xl font-bold text-white">স্কিনম্যাপ এআই</h1>
      <p className="mb-10 text-base text-teal-300">আপনার ত্বক বদলায়। আপনার যত্নও শিখুক।</p>
      <div className="w-full max-w-xs space-y-3">
        <button id="onboarding-own" onClick={() => setForm(true)} className="block w-full rounded-chip bg-teal-600 px-8 py-4 font-semibold text-white shadow-teal">শুরু করুন</button>
        <Link href="/bn/login" className="flex items-center justify-center rounded-chip border border-white/40 font-medium text-white">অ্যাকাউন্ট আছে? প্রবেশ করুন</Link>
        {me?.demo && <StartButton />}
      </div>
      <p className="mt-6 max-w-xs text-center text-xs text-white/70">এটি সাধারণ যত্নের পরামর্শ, চিকিৎসা নির্ণয় নয়।</p>
    </div>
  );
}
