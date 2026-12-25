import type { Concern, Profile } from "@/db/schema";

export const CONCERNS: { id: Concern; label: string }[] = [
  { id: "acne", label: "ব্রণ" }, { id: "dark_spots", label: "কালো দাগ" }, { id: "oil", label: "তৈলাক্ত ভাব" },
  { id: "dryness", label: "শুষ্কতা" }, { id: "redness", label: "লালচে বা সংবেদনশীল ত্বক" }, { id: "general", label: "সাধারণ যত্ন" },
];
export const SKIN: { id: Profile["skinTendency"]; label: string; hint: string }[] = [
  { id: "oily", label: "তৈলাক্ত", hint: "দুপুরে পুরো মুখ চকচক করে" }, { id: "combination", label: "মিশ্র", hint: "শুধু কপাল ও নাক তেলতেলে" },
  { id: "dry", label: "শুষ্ক", hint: "টানটান বা খসখসে লাগে" }, { id: "normal", label: "স্বাভাবিক", hint: "তেমন সমস্যা নেই" }, { id: "unknown", label: "জানি না", hint: "স্ক্যান থেকে ধারণা নেওয়া যাবে" },
];
export const SUNSCREEN: { id: Profile["sunscreenHabit"]; label: string }[] = [
  { id: "daily", label: "প্রতিদিন" }, { id: "sometimes", label: "মাঝে মাঝে" }, { id: "rarely", label: "কদাচিৎ" }, { id: "never", label: "কখনো না" },
];

export type ProfileDraft = Pick<Profile, "displayName" | "skinTendency" | "sunscreenHabit" | "cityId" | "currentProducts"> & { concern: Concern; gentleOnly: boolean };

/** Builds the profile to save. The routine only restarts when an answer that decides it has changed. */
export function profileFromDraft(d: ProfileDraft, old: Profile | null, now = new Date()): Profile {
  const same = !!old && !old.isSynthetic && old.concern === d.concern && old.skinTendency === d.skinTendency && !!old.gentleOnly === d.gentleOnly;
  return {
    ...d, displayName: d.displayName.trim().slice(0, 60), mainConcern: CONCERNS.find((c) => c.id === d.concern)!.label,
    id: old && !old.isSynthetic ? old.id : `me-${crypto.randomUUID()}`,
    createdAt: old && !old.isSynthetic ? old.createdAt : now, updatedAt: now,
    routineChangedAt: same ? (old.routineChangedAt ?? new Date(old.createdAt).toISOString()) : now.toISOString(),
    isSynthetic: false,
  };
}
