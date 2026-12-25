import type { PatientSummary } from "@/contracts";
import { clinic } from "@/server/clinic/store";
import { summarize, triageOrder } from "@/server/clinic/stats";
import { labeling } from "@/server/labeling/store";

export const publicUrl = () => (process.env.SKINMAP_PUBLIC_URL || "http://localhost:3000").replace(/\/$/, "");
export const portalUrl = (id: string) => `${publicUrl()}/bn/doctor/patients/${encodeURIComponent(id)}`;

const WHY_BN: Record<PatientSummary["status"], string> = {
  CORAL_REFER: "জরুরি লক্ষণ", CORAL_REVIEW: "পর্যালোচনা দরকার", AMBER_UNCERTAIN: "তথ্য কম",
  AMBER_CONSISTENCY: "রুটিন অনিয়মিত", AMBER_STABLE: "স্থিতিশীল", GREEN_KEEP: "উন্নতি হচ্ছে",
};

export async function triage(): Promise<PatientSummary[]> {
  const [patients, consultations] = await Promise.all([clinic.patients(), clinic.consultations()]);
  return patients.map((p) => summarize(p, consultations)).sort(triageOrder);
}

/** The doctor's morning message. It may leave this machine (Telegram), so it has patient ids and links, never names. */
export async function morningDigest() {
  const waiting = (await triage()).filter((p) => p.needsReview);
  const { stats } = await labeling.list("automation");
  const toLabel = stats.byStatus.needs_first + stats.byStatus.needs_second + stats.byStatus.disputed;
  const bn = (n: number) => n.toLocaleString("bn-BD");
  const patients = waiting.slice(0, 5).map((p) => ({ id: p.id, status: p.status, trend: p.trend, redFlags7d: p.redFlags7d, url: portalUrl(p.id) }));
  const lines = patients.map((p, i) => `${bn(i + 1)}. ${p.id}: ${p.redFlags7d ? "সাম্প্রতিক সতর্কতার লক্ষণ" : p.trend === "worsening" ? "অবস্থা খারাপ হচ্ছে" : WHY_BN[p.status]}\n${p.url}`);
  return {
    notify: waiting.length > 0 || toLabel > 0,
    needsReview: waiting.length,
    photosToLabel: toLabel,
    patients,
    messageBn: [`আজ ${bn(waiting.length)} জন রোগীর পর্যালোচনা দরকার।`, ...lines, ...(toLabel ? [`${bn(toLabel)}টি ছবির লেবেল বাকি।`] : [])].join("\n"),
  };
}
