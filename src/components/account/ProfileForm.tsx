"use client";

import { useState, type FormEvent } from "react";
import { useTranslations } from "next-intl";
import type { Profile } from "@/db/schema";
import { BANGLADESH_CITIES } from "@/lib/constants";
import { CONCERNS, SKIN, SUNSCREEN, type ProfileDraft } from "@/lib/profile-options";
import { cn } from "@/lib/utils";

function Choices<T extends string>({ legend, options, value, onChange }: { legend: string; options: { id: T; label: string; hint?: string }[]; value: T | null; onChange: (v: T) => void }) {
  return (
    <fieldset>
      <legend className="mb-2 text-sm font-semibold text-navy-950">{legend}</legend>
      <div className="flex flex-wrap gap-2">
        {options.map((o) => (
          <button type="button" key={o.id} aria-pressed={value === o.id} onClick={() => onChange(o.id)}
            className={cn("rounded-2xl border px-4 py-2 text-left text-sm font-medium", value === o.id ? "border-teal-600 bg-teal-600 text-white" : "border-surface-200 bg-white text-navy-950")}>
            {o.label}{o.hint && <span className={cn("block text-xs font-normal", value === o.id ? "text-white/90" : "text-slate-600")}>{o.hint}</span>}
          </button>
        ))}
      </div>
    </fieldset>
  );
}

/** The questions that decide the first routine. Used at the start and later on the profile page. */
export function ProfileForm({ initial, submitLabel, onSubmit }: { initial?: Profile; submitLabel: string; onSubmit: (d: ProfileDraft) => void | Promise<void> }) {
  const t = useTranslations();
  const [name, setName] = useState(initial?.displayName ?? "");
  const [concern, setConcern] = useState<ProfileDraft["concern"] | null>(initial?.concern ?? null);
  const [skin, setSkin] = useState<ProfileDraft["skinTendency"] | null>(initial?.skinTendency ?? null);
  const [habit, setHabit] = useState<ProfileDraft["sunscreenHabit"] | null>(initial?.sunscreenHabit ?? null);
  const [gentle, setGentle] = useState<"yes" | "no" | null>(initial ? (initial.gentleOnly ? "yes" : "no") : null);
  const [city, setCity] = useState(initial?.cityId ?? "dhaka");
  const [products, setProducts] = useState(initial?.currentProducts.join(", ") ?? "");
  const [missing, setMissing] = useState(false);

  const submit = (e: FormEvent) => {
    e.preventDefault();
    if (!name.trim() || !concern || !skin || !habit || !gentle) return setMissing(true);
    void onSubmit({ displayName: name, concern, skinTendency: skin, sunscreenHabit: habit, gentleOnly: gentle === "yes", cityId: city, currentProducts: products.split(/[,،\n]/).map((p) => p.trim().slice(0, 80)).filter(Boolean).slice(0, 20) });
  };
  const input = "mt-2 block min-h-12 w-full rounded-xl border border-surface-200 bg-white px-3 text-base text-navy-950";
  return (
    <form onSubmit={submit} className="space-y-6 text-left">
      <label className="block text-sm font-semibold text-navy-950">আপনার নাম<input value={name} onChange={(e) => setName(e.target.value)} maxLength={60} autoComplete="given-name" className={input} /></label>
      <Choices legend="প্রধানত কী ঠিক করতে চান?" options={CONCERNS} value={concern} onChange={setConcern} />
      <Choices legend="আপনার ত্বক কেমন?" options={SKIN} value={skin} onChange={setSkin} />
      <Choices legend="সানস্ক্রিন কত ঘন ঘন লাগান?" options={SUNSCREEN} value={habit} onChange={setHabit} />
      <div>
        <Choices legend="নিচের কোনোটি কি আপনার বেলায় ঠিক?" options={[{ id: "yes" as const, label: "হ্যাঁ" }, { id: "no" as const, label: "না" }]} value={gentle} onChange={setGentle} />
        <p className="mt-2 text-xs leading-relaxed text-slate-600">বয়স ১৮-এর কম, গর্ভবতী বা বুকের দুধ খাওয়াচ্ছেন, ত্বকের চিকিৎসা চলছে, বা কোনো প্রসাধনীতে অ্যালার্জি আছে। হ্যাঁ হলে রুটিনে শুধু মৃদু পণ্য থাকবে।</p>
      </div>
      <label className="block text-sm font-semibold text-navy-950">শহর (রোদ ও আবহাওয়ার জন্য)
        <select value={city} onChange={(e) => setCity(e.target.value)} className={input}>{BANGLADESH_CITIES.map((c) => <option key={c.id} value={c.id}>{t(c.nameKey)}</option>)}</select>
      </label>
      <label className="block text-sm font-semibold text-navy-950">এখন যা ব্যবহার করেন (ঐচ্ছিক)<input value={products} onChange={(e) => setProducts(e.target.value)} placeholder="ফেসওয়াশ, ক্রিম" className={input} /></label>
      {missing && <p role="alert" className="text-sm text-coral-dark">নাম লিখুন এবং প্রতিটি প্রশ্নের একটি উত্তর বেছে নিন।</p>}
      <button className="w-full rounded-2xl bg-teal-600 py-3 font-semibold text-white">{submitLabel}</button>
    </form>
  );
}
