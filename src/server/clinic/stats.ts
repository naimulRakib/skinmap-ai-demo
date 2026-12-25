import type { CohortStats, Consultation, DailyRecord, Patient, PatientSummary } from "@/contracts";
import { DECISION_STATES } from "@/contracts";

/**
 * Symptom index for one day (lower is better), from whatever was measured that day:
 *   irritation x 15  +  2 per g/m2/h of TEWL above 10  +  20 per pH unit above 5.0
 *   + 1.5 per erythema unit above 10  +  1.2 per acne lesion
 * A demo heuristic for ranking and trends, not a clinical score. Null when nothing was measured or reported.
 */
export function symptomIndex(d: DailyRecord): number | null {
  const parts: number[] = [];
  if (d.checkedIn) parts.push(d.irritation * 15);
  const s = d.sensor;
  if (s?.tewl !== undefined) parts.push(Math.max(0, s.tewl - 10) * 2);
  if (s?.ph !== undefined) parts.push(Math.max(0, s.ph - 5) * 20);
  if (s?.erythema !== undefined) parts.push(Math.max(0, s.erythema - 10) * 1.5);
  if (d.scan?.acneCount !== undefined) parts.push(d.scan.acneCount * 1.2);
  if (parts.length === 0) return null;
  return Math.round(parts.reduce((a, b) => a + b, 0) * 10) / 10;
}

const mean = (xs: number[]) => (xs.length ? xs.reduce((a, b) => a + b, 0) / xs.length : null);
const lastN = <T,>(xs: T[], n: number) => xs.slice(Math.max(0, xs.length - n));

/** Carry the last scan's acne count forward so days without a scan still reflect the lesion burden. */
function withCarriedAcne(days: DailyRecord[]): DailyRecord[] {
  let acne: number | undefined;
  return days.map((d) => {
    if (d.scan?.acneCount !== undefined) acne = d.scan.acneCount;
    return acne !== undefined && !d.scan ? { ...d, scan: { acneCount: acne, rednessIdx: 0, ita: 0 } } : d;
  });
}

/** improving / worsening when the last 7 days' mean symptom index moved >15% (and >2 points) from the 7 days before. */
export function trendOf(days: DailyRecord[]): PatientSummary["trend"] {
  const idx = withCarriedAcne(days).map(symptomIndex);
  const recent = lastN(idx, 7).filter((x): x is number => x !== null);
  const before = idx.slice(Math.max(0, idx.length - 14), Math.max(0, idx.length - 7)).filter((x): x is number => x !== null);
  if (recent.length < 3 || before.length < 3) return "unknown";
  const a = mean(before)!, b = mean(recent)!;
  const delta = b - a;
  if (Math.abs(delta) < 2 || Math.abs(delta) < 0.15 * Math.max(a, 1)) return "stable";
  return delta < 0 ? "improving" : "worsening";
}

export function summarize(p: Patient, consultations: Consultation[]): PatientSummary {
  const days = p.days;
  const last = days[days.length - 1];
  const week = lastN(days, 7);
  const checked = week.filter((d) => d.checkedIn);
  const redFlags7d = week.reduce((n, d) => n + d.redFlags.length, 0);
  const mine = consultations.filter((c) => c.patientId === p.id);
  const lastConsult = mine.map((c) => c.createdAt).sort().at(-1) ?? null;
  const trend = trendOf(days);
  const status = last?.decisionState ?? "AMBER_UNCERTAIN";
  const reviewedRecently = lastConsult !== null && last && lastConsult.slice(0, 10) >= lastN(days, 7)[0].date;
  const flagged = status.startsWith("CORAL") || redFlags7d > 0 || trend === "worsening";
  const carried = withCarriedAcne(days);
  return {
    id: p.id, displayName: p.displayName, age: p.age, sex: p.sex, cityId: p.cityId, skinTendency: p.skinTendency,
    mainConcern: p.mainConcern, synthetic: p.synthetic, live: p.live, sharedAt: p.sharedAt,
    status, reasons: last?.decisionReasons ?? [],
    daysTracked: days.length,
    lastActivity: [...days].reverse().find((d) => d.checkedIn || d.sensor || d.scan)?.date ?? null,
    adherence7d: Math.round(mean(checked.map((d) => d.adherencePct)) ?? 0),
    redFlags7d,
    trend,
    spark: lastN(carried, 14).map(symptomIndex),
    consultations: mine.length,
    needsReview: flagged && !reviewedRecently,
  };
}

/** Sort for triage: urgent first (red flags / CORAL), then worsening, then the rest by name. */
export function triageOrder(a: PatientSummary, b: PatientSummary): number {
  const rank = (s: PatientSummary) =>
    (s.status === "CORAL_REFER" ? 0 : s.status === "CORAL_REVIEW" ? 1 : s.redFlags7d > 0 ? 1.5 : s.trend === "worsening" ? 2 : s.status.startsWith("AMBER") ? 3 : 4) -
    (s.live ? 0.5 : 0);
  return rank(a) - rank(b) || a.displayName.localeCompare(b.displayName);
}

export function cohortStats(patients: Patient[], consultations: Consultation[], now = new Date()): CohortStats {
  const summaries = patients.map((p) => summarize(p, consultations));
  const statusCounts = Object.fromEntries(DECISION_STATES.map((s) => [s, 0])) as CohortStats["statusCounts"];
  const trendCounts = { improving: 0, stable: 0, worsening: 0, unknown: 0 } as CohortStats["trendCounts"];
  for (const s of summaries) {
    statusCounts[s.status]++;
    trendCounts[s.trend]++;
  }

  // cohort mean adherence per calendar day over the last 30 days
  const dates = [...new Set(patients.flatMap((p) => p.days.map((d) => d.date)))].sort();
  const adherenceSeries = lastN(dates, 30).map((date) => {
    const vals = patients.flatMap((p) => p.days.filter((d) => d.date === date && d.checkedIn).map((d) => d.adherencePct));
    const m = mean(vals);
    return { date, mean: m === null ? null : Math.round(m) };
  });

  const week = patients.flatMap((p) => lastN(p.days, 7));
  const phs = week.map((d) => d.sensor?.ph).filter((x): x is number => x !== undefined);
  const tewls = week.map((d) => d.sensor?.tewl).filter((x): x is number => x !== undefined);
  const acneChanges = patients
    .map((p) => {
      const scans = p.days.filter((d) => d.scan?.acneCount !== undefined);
      if (scans.length < 4) return null;
      const first = mean(scans.slice(0, 2).map((d) => d.scan!.acneCount!))!;
      const lastTwo = mean(lastN(scans, 2).map((d) => d.scan!.acneCount!))!;
      return lastTwo - first;
    })
    .filter((x): x is number => x !== null);
  const r1 = (x: number | null) => (x === null ? null : Math.round(x * 10) / 10);

  return {
    patients: patients.length,
    livePatients: patients.filter((p) => p.live).length,
    needsReview: summaries.filter((s) => s.needsReview).length,
    redFlags7d: summaries.reduce((n, s) => n + s.redFlags7d, 0),
    meanAdherence7d: Math.round(mean(summaries.filter((s) => s.daysTracked > 0).map((s) => s.adherence7d)) ?? 0),
    trendCounts,
    statusCounts,
    adherenceSeries,
    avgPh7d: r1(mean(phs)),
    avgTewl7d: r1(mean(tewls)),
    acneChangeMean: r1(mean(acneChanges)),
    consultations: consultations.length,
    generatedAt: now.toISOString(),
  };
}
