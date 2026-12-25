import Anthropic from "@anthropic-ai/sdk";
import { z } from "zod";
import { DoctorBriefSchema, type DailyRecord, type DoctorBrief, type Patient, type PatientSummary } from "@/contracts";
import { getBlock, ROUTINE_BLOCKS } from "@/core/routine/builder";
import { bnDigits as bn } from "@/lib/format-bn";

/**
 * Decision support for doctors: a structured brief over a patient's day-by-day record.
 * Claude when credentials exist; otherwise (or on error / refusal / invalid output) a deterministic rule-based brief.
 * Suggestions only: the doctor decides, and nothing here reaches the patient unless the doctor sends it.
 */

export const DOCTOR_MODEL = process.env.CLAUDE_DOCTOR_MODEL || "claude-opus-5-5";

const OutputSchema = DoctorBriefSchema.omit({ source: true, model: true });
const outputJsonSchema = (() => {
  const s = z.toJSONSchema(OutputSchema) as Record<string, unknown>;
  delete s.$schema;
  return s;
})();

const SYSTEM = `You are a clinical decision-support assistant for a dermatologist reviewing a patient in SkinMap, a skin-care
monitoring app. You get the patient's profile, current routine and a day-by-day table (check-ins, routine adherence,
irritation 0-3, red flags, probe readings: pH, TEWL in g/m2/h, hydration in AU, erythema index; camera acne count).

- Write every text field in clear, concise Bengali for the doctor, with Bengali digits. Keep pH and TEWL as they are.
- Every trend finding must cite its evidence: the dates and the values, e.g. "pH ৫.১ (৬-১২ নভেম্বর), পরে ৬.২ (১-৫ ডিসেম্বর)".
- Healthy reference points: skin surface pH about 4.7-5.5; facial TEWL above ~18 suggests barrier stress;
  hydration below ~35 AU reads as dry; erythema index above ~15 is visibly redder.
- Routine suggestions may only use these block ids: ${ROUTINE_BLOCKS.map((b) => b.id).join(", ")}.
  "pause" or "remove" applies to a block in the current routine; "add" to one that is not.
- Do not name prescription drugs or doses. Recommend in-person review when there are red flags (swelling, breathing
  difficulty, bleeding, rapid change, severe pain) or a clearly worsening course.
- Data can be synthetic or come from low-cost sensors: say so in "confidence" when data is sparse or inconsistent.
- You are supporting, not replacing, the doctor's judgement.`;

function table(days: DailyRecord[]): string {
  const f = (x: number | undefined, d = 1) => (x === undefined ? "-" : x.toFixed(d));
  const rows = days.map((d) =>
    [d.date, d.checkedIn ? "y" : "n", d.checkedIn ? `${d.adherencePct}%` : "-", d.checkedIn ? d.irritation : "-",
      d.redFlags.join("+") || "-", f(d.sensor?.ph, 2), f(d.sensor?.tewl), f(d.sensor?.hydration, 0), f(d.sensor?.erythema),
      d.scan?.acneCount ?? "-", d.decisionState].join(" | "));
  return ["date | checked-in | adherence | irritation | red flags | pH | TEWL | hydration | erythema | acne | engine status", ...rows].join("\n");
}

function patientPrompt(p: Patient, s: PatientSummary): string {
  const routine = p.routine.steps.map((x) => `${x.period}: ${getBlock(x.blockId)?.nameEn ?? x.blockId} [${x.blockId}]${x.addedBy === "doctor" ? " (doctor-added)" : ""}`);
  return [
    `Patient: ${p.displayName}${p.age ? `, ${p.age}${p.sex ?? ""}` : ""}, city ${p.cityId}, skin type ${p.skinTendency}.`,
    `Main concern: ${p.mainConcern}`,
    `Data: ${p.synthetic ? "SYNTHETIC demo patient" : "live app user (sensor may be the simulator)"}; ${s.daysTracked} days tracked.`,
    `Engine status today: ${s.status} (${s.reasons.join(", ") || "-"}); 7-day adherence ${s.adherence7d}%; trend ${s.trend}.`,
    `Routine (unchanged since ${p.routine.changedAt}):`, ...routine.map((r) => `- ${r}`),
    "", "Day-by-day record (oldest first):", table(p.days.slice(-30)),
  ].join("\n");
}

// ── deterministic fallback ────────────────────────────────────────────────
const avg = (xs: (number | undefined)[]) => {
  const v = xs.filter((x): x is number => x !== undefined);
  return v.length ? v.reduce((a, b) => a + b, 0) / v.length : undefined;
};

const day = (iso: string) => new Date(`${iso}T00:00:00Z`).toLocaleDateString("bn-BD", { day: "numeric", month: "long", timeZone: "UTC" });
const FLAG: Record<string, string> = { swelling: "ফোলা", breathing: "শ্বাস নিতে কষ্ট", bleeding: "রক্তপাত", rapidChange: "দ্রুত পরিবর্তন", severePain: "তীব্র ব্যথা" };
const STATE: Record<PatientSummary["status"], string> = { GREEN_KEEP: "অবস্থা ঠিক আছে", AMBER_STABLE: "নজরে রাখা দরকার", AMBER_UNCERTAIN: "তথ্য এখনো কম", AMBER_CONSISTENCY: "রুটিন বাদ পড়ছে", CORAL_REVIEW: "দেখা দরকার", CORAL_REFER: "এখনই দেখা দরকার" };
const TREND = { improving: "ভালো হচ্ছে", worsening: "খারাপ হচ্ছে", stable: "স্থির", unknown: "গতি বলার সময় হয়নি" };

export function templateBrief(p: Patient, s: PatientSummary): DoctorBrief {
  const days = p.days;
  const first = days.slice(0, Math.min(7, days.length));
  const recent = days.slice(-7);
  const span = (ds: DailyRecord[]) => (ds.length ? `${day(ds[0].date)} থেকে ${day(ds[ds.length - 1].date)}` : "-");
  const findings: DoctorBrief["trendFindings"] = [];
  const concerns: string[] = [];
  const has = (id: string) => p.routine.steps.some((x) => x.blockId === id);

  const metric = (label: string, pick: (d: DailyRecord) => number | undefined, digits: number, minDelta: number) => {
    const a = avg(first.map(pick)), b = avg(recent.map(pick));
    if (a === undefined || b === undefined || days.length < 10 || Math.abs(b - a) < minDelta) return;
    findings.push({ finding: `${label} ${b > a ? "বেড়েছে" : "কমেছে"}: ${bn(a.toFixed(digits))} থেকে ${bn(b.toFixed(digits))}`, evidence: `গড়, ${span(first)}, তারপর ${span(recent)}` });
  };
  metric("ত্বকের পিএইচ (pH)", (d) => d.sensor?.ph, 2, 0.3);
  metric("পানি হারানো (TEWL)", (d) => d.sensor?.tewl, 1, 4);
  metric("আর্দ্রতা", (d) => d.sensor?.hydration, 0, 6);
  metric("লালচে ভাব", (d) => d.sensor?.erythema, 1, 4);
  metric("ব্রণের সংখ্যা", (d) => d.scan?.acneCount, 0, 4);
  metric("রুটিন মানা (%)", (d) => (d.checkedIn ? d.adherencePct : undefined), 0, 15);

  const flagged = days.filter((d) => d.redFlags.length).slice(-3);
  for (const d of flagged) concerns.push(`বিপদের লক্ষণ, ${day(d.date)}: ${d.redFlags.map((f) => FLAG[f] ?? f).join(", ")}${d.note ? ` ("${d.note}")` : ""}`);
  const ph = avg(recent.map((d) => d.sensor?.ph)), tewl = avg(recent.map((d) => d.sensor?.tewl));
  const hyd = avg(recent.map((d) => d.sensor?.hydration)), irr = Math.max(0, ...recent.map((d) => d.irritation));
  if (ph !== undefined && ph > 5.5) concerns.push(`ত্বকের পিএইচ বেশি: গত সপ্তাহে গড় ${bn(ph.toFixed(2))}`);
  if (tewl !== undefined && tewl > 18) concerns.push(`ত্বকের বাধা দুর্বল: গত সপ্তাহে পানি হারানো (TEWL) গড়ে ${bn(tewl.toFixed(1))}`);
  if (hyd !== undefined && hyd < 35) concerns.push(`শুষ্ক ত্বক: গড় আর্দ্রতা ${bn(hyd.toFixed(0))}`);
  if (irr >= 2) concerns.push(`এ সপ্তাহে জ্বালা ৩-এর মধ্যে ${bn(irr)} পর্যন্ত উঠেছে`);
  if (s.adherence7d < 60 && s.daysTracked >= 7) concerns.push(`রুটিন কম মানছেন (৭ দিনে ${bn(s.adherence7d)}%), তাই ফল এখনো বিচার করা যায় না`);
  if (s.daysTracked < 7) concerns.push(`মাত্র ${bn(s.daysTracked)} দিনের তথ্য, এখনো বলার সময় হয়নি`);

  const suggestions: DoctorBrief["routineSuggestions"] = [];
  const barrier = (tewl ?? 0) > 18 || (ph ?? 0) > 5.5 || irr >= 2;
  if (barrier || flagged.length) {
    for (const id of ["gentle-exfoliant", "salicylic-acid-2-percent", "azelaic-acid-10"]) {
      if (has(id)) suggestions.push({ action: "pause", blockId: id, period: "evening", rationale: "ত্বকের বাধা সেরে ওঠা পর্যন্ত সক্রিয় উপাদান বন্ধ থাকুক" });
    }
    if (!has("ceramide-moisturizer")) suggestions.push({ action: "add", blockId: "ceramide-moisturizer", period: "evening", rationale: "ত্বকের বাধা সারায়, পানি হারানো কমায়" });
  } else if ((hyd ?? 99) < 35 && !has("ceramide-moisturizer")) {
    suggestions.push({ action: "add", blockId: "ceramide-moisturizer", period: "evening", rationale: "আর্দ্রতা কম" });
  }
  const acne = avg(recent.map((d) => d.scan?.acneCount));
  if (!barrier && acne !== undefined && acne > 15 && !has("salicylic-acid-2-percent") && s.adherence7d >= 60) {
    suggestions.push({ action: "add", blockId: "salicylic-acid-2-percent", period: "evening", rationale: `ব্রণ কমছে না (প্রায় ${bn(acne.toFixed(0))}টি)` });
  }

  const questions = [
    ...(flagged.length || barrier ? ["গত দুই সপ্তাহে নতুন কোনো পণ্য, প্রসাধনী বা ওষুধ শুরু করেছেন?"] : []),
    ...(barrier ? ["এক্সফোলিয়েন্ট বা এসিডের পণ্য আসলে কত ঘন ঘন ব্যবহার করছেন?"] : []),
    ...(s.adherence7d < 60 ? ["রুটিন মানতে বাধা কী: খরচ, সময়, না পার্শ্বপ্রতিক্রিয়া?"] : []),
    "দিনে কতক্ষণ রোদে থাকেন, সানস্ক্রিন মাখেন?",
  ];

  return {
    summary: `${p.displayName}: ${STATE[s.status]}, ${TREND[s.trend]}। ৭ দিনে ${bn(s.adherence7d)}% রুটিন মেনেছেন, মোট ${bn(s.daysTracked)} দিনের তথ্য আছে।`,
    trendFindings: findings,
    concerns,
    suggestedQuestions: questions,
    routineSuggestions: suggestions,
    referralNeeded: flagged.length > 0 || s.status === "CORAL_REFER",
    confidence: s.daysTracked < 7 ? "low" : "medium",
    source: "rules",
  };
}

// ── Claude ────────────────────────────────────────────────────────────────
interface Result {
  stop_reason: string | null;
  model?: string;
  content: Array<{ type: string; text?: string }>;
}

export function createDoctorAi(deps: { client: Anthropic | null; model?: string }) {
  const model = deps.model ?? DOCTOR_MODEL;
  return {
    async brief(p: Patient, s: PatientSummary): Promise<DoctorBrief & { fallbackReason?: string }> {
      const fallback = (reason: string) => ({ ...templateBrief(p, s), fallbackReason: reason });
      if (!deps.client) return fallback("no_key");
      try {
        const res = (await deps.client.beta.messages.create(
          {
            model,
            max_tokens: 16000,
            betas: ["server-side-fallback-2026-07-01"],
            fallbacks: "default",
            system: SYSTEM,
            messages: [{ role: "user", content: patientPrompt(p, s) }],
            output_config: { effort: "medium", format: { type: "json_schema", schema: outputJsonSchema } },
          },
          { timeout: 90_000, maxRetries: 1 },
        )) as unknown as Result;
        if (res.stop_reason === "refusal") return fallback("refusal");
        if (res.stop_reason === "max_tokens") return fallback("truncated");
        const text = res.content.filter((b) => b.type === "text").map((b) => b.text ?? "").join("");
        let parsed: unknown;
        try {
          parsed = JSON.parse(text);
        } catch {
          return fallback("invalid_output");
        }
        const out = OutputSchema.safeParse(parsed);
        if (!out.success) return fallback("invalid_output");
        return {
          ...out.data,
          routineSuggestions: out.data.routineSuggestions.filter((r) => getBlock(r.blockId)),   // never suggest a block that does not exist
          source: "claude",
          model: res.model ?? model,
        };
      } catch (e) {
        if (e instanceof Anthropic.RateLimitError) return fallback("rate_limited");
        if (e instanceof Anthropic.APIConnectionError) return fallback("offline");
        return fallback("error");
      }
    },
  };
}
