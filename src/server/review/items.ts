import { createHash } from "node:crypto";
import { ROUTINE_BLOCKS } from "@/core/routine/builder";
import { RED_FLAG_REPLY } from "@/core/safety/redFlagText";
import { DECISION_THRESHOLDS as T } from "@/lib/constants";
import { demoMode } from "@/server/account/session";
import { bnDigits as n } from "@/lib/format-bn";
import { all } from "@/server/db";

/** Everything medical that the app tells people by fixed rules, as items a dermatologist can approve one by one. */
export interface ReviewItem { id: string; kind: "product" | "rule" | "text"; title: string; lines: string[] }

const RULE_ITEMS: ReviewItem[] = [
  { id: "rule:red-flag", kind: "rule", title: "বিপদের লক্ষণ", lines: ["ফোলা, শ্বাস নিতে কষ্ট, রক্তপাত, দ্রুত পরিবর্তন বা তীব্র ব্যথার যেকোনো একটি।", "ফল: রুটিন থামে, জরুরি নম্বর (৯৯৯) দেখানো হয়, চর্মরোগ বিশেষজ্ঞ দেখাতে বলা হয়।"] },
  { id: "rule:irritation", kind: "rule", title: "জ্বালা", lines: [`গত ৭ দিনে একবার জ্বালা ${n(T.IRRITATION_LEVEL_THRESHOLD)} বা বেশি (০ থেকে ৩-এর মধ্যে), অথবা যেকোনো মাত্রার জ্বালা ${n(T.IRRITATION_REPORTS_THRESHOLD)} বার।`, "ফল: রুটিন সহজ হয়, সক্রিয় উপাদান বন্ধ থাকে, চর্মরোগ বিশেষজ্ঞ দেখাতে বলা হয়।"] },
  { id: "rule:barrier", kind: "rule", title: "প্রোবে ত্বকের দুর্বল বাধা ও লালচে ভাব", lines: ["পানি হারানো বেশি বা পিএইচ বেশি: রুটিন সহজ, নতুন পণ্য নয়।", "শুধু লালচে ভাব বেশি: নতুন পণ্য নয়। দুটো একসঙ্গে: রুটিন সহজ, আর চর্মরোগ বিশেষজ্ঞ দেখাতে বলা হয়।"] },
  { id: "rule:data", kind: "rule", title: "কখন তথ্য যথেষ্ট", lines: [`১৪ দিনে অন্তত ${n(T.MIN_SCANS_14D)}টি তুলনা করার মতো স্ক্যান আর ৭ দিনে ${n(T.MIN_CHECKINS_7D)}টি চেক-ইন। না হলে অ্যাপ বলে, এখনো জানে না।`] },
  { id: "rule:adherence", kind: "rule", title: "রুটিন মানা", lines: [`${n(T.MIN_ADHERENCE)}%-এর কম: নিয়মিত হওয়াই লক্ষ্য, কিছু বদলানো হয় না।`, `${n(T.GREEN_ADHERENCE)}% বা বেশি, জ্বালা নেই, চোখে পড়ার মতো অবনতি নেই: রুটিন একই থাকে।`] },
  { id: "rule:freeze", kind: "rule", title: "রুটিন স্থির রাখা", lines: [`একবার বদলালে ${n(T.ROUTINE_FREEZE_DAYS)} দিন রুটিন একই থাকে। জ্বালা, বিপদের লক্ষণ বা ডাক্তারের পরামর্শ থাকলে ব্যতিক্রম।`] },
  { id: "rule:first-routine", kind: "rule", title: "নতুন ব্যবহারকারীর প্রথম রুটিন", lines: ["সবার জন্য: সকাল-রাতে মৃদু ক্লিনজার, সকালে এসপিএফ ৫০ সানস্ক্রিন, রাতে ময়েশ্চারাইজার (শুষ্ক বা লালচে ত্বকে সেরামাইড ক্রিম; তৈলাক্ত ত্বকে সকালে তেলমুক্ত জেল)।", "রাতে সর্বোচ্চ একটি সক্রিয় উপাদান: ব্রণে এক রাত পরপর স্যালিসিলিক এসিড ২%, তেলে নিয়াসিনামাইড ৫%, কালো দাগে অ্যাজেলাইক এসিড ১০%।", "সক্রিয় উপাদান নয়: বয়স ১৮-এর কম, গর্ভবতী বা বুকের দুধ খাওয়ান, ত্বকের চিকিৎসা চলছে, বা পণ্যে অ্যালার্জি আছে। শুষ্কতা, লালচে ভাব বা সাধারণ যত্নেও নয়।"] },
  { id: "rule:rest-nights", kind: "rule", title: "বিশ্রামের রাত", lines: ["স্যালিসিলিক এসিড এক রাত পরপর। এক্সফোলিয়েন্ট চার রাতে একবার। দুটো কখনো এক রাতে নয়।"] },
  { id: "rule:sun", kind: "rule", title: "রোদ থেকে সুরক্ষা", lines: ["বাইরে যাওয়ার ১৫ মিনিট আগে সানস্ক্রিন, ইউভি ৩ বা বেশি থাকলে বাইরে প্রতি ২ ঘণ্টায় আবার, ইউভি ৮ থেকে জোরালো সতর্কতা।"] },
  { id: "text:red-flag", kind: "text", title: "চ্যাটে জরুরি বার্তার উত্তর", lines: [RED_FLAG_REPLY] },
];

export const REVIEW_ITEMS: readonly ReviewItem[] = [
  ...ROUTINE_BLOCKS.map((b): ReviewItem => ({
    id: `block:${b.id}`, kind: "product", title: b.nameBn,
    lines: [`${b.categoryBn}, ${b.periods.map((p) => (p === "morning" ? "সকাল" : "রাত")).join(" ও ")}`, b.whyBn, ...b.howBn, `পরিমাণ: ${b.amountBn}`, `অপেক্ষা: ${b.waitBn}`, `কত ঘন ঘন: ${b.frequencyBn}`, b.tipBn, ...(b.avoidWithBn ? [`একসাথে নয়: ${b.avoidWithBn}`] : [])],
  })),
  ...RULE_ITEMS,
];
/** Changes when the wording or a threshold changes, so an old approval never covers new content. */
export const versionOf = (i: ReviewItem) => createHash("sha256").update(JSON.stringify([i.title, i.lines])).digest("hex").slice(0, 12);

export const APPROVALS_NEEDED = 2;
export interface ReviewRow { item_id: string; version: string; reviewer_id: string; verdict: "approved" | "changes"; comment: string; created_at: number; name: string; license: string | null; demo: number }

export function reviewStatus() {
  const rows = all<ReviewRow>("SELECT r.*, u.name, u.license, u.demo FROM reviews r JOIN users u ON u.id = r.reviewer_id ORDER BY r.created_at").filter((r) => !r.demo || demoMode()); // a demo doctor's vote never counts for real users
  return REVIEW_ITEMS.map((i) => {
    const version = versionOf(i);
    const current = rows.filter((r) => r.item_id === i.id && r.version === version);
    const approvals = current.filter((r) => r.verdict === "approved").length;
    const status = current.some((r) => r.verdict === "changes") ? "changes" as const : approvals >= APPROVALS_NEEDED ? "reviewed" as const : "draft" as const;
    return { ...i, version, status, approvals, reviews: current.map((r) => ({ reviewerId: r.reviewer_id, name: r.name, license: r.license, verdict: r.verdict, comment: r.comment, at: r.created_at })) };
  });
}
export type ReviewView = ReturnType<typeof reviewStatus>[number];
