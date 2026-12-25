import { createHash } from "node:crypto";
import { ROUTINE_BLOCKS } from "@/core/routine/builder";
import { RED_FLAG_REPLY } from "@/core/safety/redFlagText";
import { DECISION_THRESHOLDS as T } from "@/lib/constants";
import { all } from "@/server/db";

/** Everything medical that the app tells people by fixed rules, as items a dermatologist can approve one by one. */
export interface ReviewItem { id: string; kind: "product" | "rule" | "text"; titleEn: string; lines: string[] }

const RULE_ITEMS: ReviewItem[] = [
  { id: "rule:red-flag", kind: "rule", titleEn: "Warning signs", lines: ["Any of: swelling, trouble breathing, bleeding, rapid change, severe pain.", "Result: pause the routine, show emergency help (999) and advise seeing a dermatologist."] },
  { id: "rule:irritation", kind: "rule", titleEn: "Irritation", lines: [`Irritation of level ${T.IRRITATION_LEVEL_THRESHOLD} or more (scale 0-3) once, or any irritation reported ${T.IRRITATION_REPORTS_THRESHOLD} times, in the last 7 days.`, "Result: simplify the routine, stop active ingredients, advise seeing a dermatologist."] },
  { id: "rule:barrier", kind: "rule", titleEn: "Barrier stress and redness from the probe", lines: ["High water loss or alkaline pH: simplify the routine, no new products.", "High redness alone: no new products. Both together: simplify and advise seeing a dermatologist."] },
  { id: "rule:data", kind: "rule", titleEn: "When there is enough data", lines: [`At least ${T.MIN_SCANS_14D} comparable face scans in 14 days and ${T.MIN_CHECKINS_7D} check-ins in 7 days. Otherwise the app says it does not know yet.`] },
  { id: "rule:adherence", kind: "rule", titleEn: "Following the routine", lines: [`Below ${T.MIN_ADHERENCE}%: work on consistency, change nothing.`, `${T.GREEN_ADHERENCE}% or more, no irritation and no visible worsening: keep the routine.`] },
  { id: "rule:freeze", kind: "rule", titleEn: "Routine freeze", lines: [`After a change the routine stays the same for ${T.ROUTINE_FREEZE_DAYS} days, unless there is irritation or a warning sign, or a doctor changes it.`] },
  { id: "rule:first-routine", kind: "rule", titleEn: "First routine for a new user", lines: ["Everyone: gentle cleanser morning and night, sunscreen SPF 50 in the morning, moisturizer at night (ceramide cream for dry skin or redness; oil-free gel in the morning for oily skin).", "At most ONE active ingredient, at night: salicylic acid 2% every other night for acne, niacinamide 5% for oil, azelaic acid 10% for dark spots.", "No active ingredient for: under 18, pregnant or breastfeeding, on skin treatment, or known product allergy; nor for dryness, redness or general care."] },
  { id: "rule:rest-nights", kind: "rule", titleEn: "Rest nights", lines: ["Salicylic acid every second night. Exfoliant one night in four. Never both on the same night."] },
  { id: "rule:sun", kind: "rule", titleEn: "Sun protection", lines: ["Sunscreen 15 minutes before going out, again every 2 hours outdoors while UV is 3 or more, stronger warning from UV 8."] },
  { id: "text:red-flag", kind: "text", titleEn: "Reply to an emergency message in the chat", lines: [RED_FLAG_REPLY] },
];

export const REVIEW_ITEMS: readonly ReviewItem[] = [
  ...ROUTINE_BLOCKS.map((b): ReviewItem => ({
    id: `block:${b.id}`, kind: "product", titleEn: b.nameEn,
    lines: [`${b.nameBn} · ${b.categoryBn} · ${b.periods.join(", ")}`, b.whyBn, ...b.howBn, `পরিমাণ: ${b.amountBn}`, `অপেক্ষা: ${b.waitBn}`, `কত ঘন ঘন: ${b.frequencyBn}`, b.tipBn, ...(b.avoidWithBn ? [`একসাথে নয়: ${b.avoidWithBn}`] : [])],
  })),
  ...RULE_ITEMS,
];
/** Changes when the wording or a threshold changes, so an old approval never covers new content. */
export const versionOf = (i: ReviewItem) => createHash("sha256").update(JSON.stringify([i.titleEn, i.lines])).digest("hex").slice(0, 12);

export const APPROVALS_NEEDED = 2;
export interface ReviewRow { item_id: string; version: string; reviewer_id: string; verdict: "approved" | "changes"; comment: string; created_at: number; name: string; license: string | null }

export function reviewStatus() {
  const rows = all<ReviewRow>("SELECT r.*, u.name, u.license FROM reviews r JOIN users u ON u.id = r.reviewer_id ORDER BY r.created_at");
  return REVIEW_ITEMS.map((i) => {
    const version = versionOf(i);
    const current = rows.filter((r) => r.item_id === i.id && r.version === version);
    const approvals = current.filter((r) => r.verdict === "approved").length;
    const status = current.some((r) => r.verdict === "changes") ? "changes" as const : approvals >= APPROVALS_NEEDED ? "reviewed" as const : "draft" as const;
    return { ...i, version, status, approvals, reviews: current.map((r) => ({ reviewerId: r.reviewer_id, name: r.name, license: r.license, verdict: r.verdict, comment: r.comment, at: r.created_at })) };
  });
}
export type ReviewView = ReturnType<typeof reviewStatus>[number];
