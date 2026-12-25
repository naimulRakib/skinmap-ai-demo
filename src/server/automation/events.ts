import type { PatientSummary } from "@/contracts";
import { apiKey } from "@/server/clinic/http";
import { portalUrl } from "./digest";

const sent = new Set<string>();

/**
 * Tells the automation server (n8n) that a patient who shared their data needs a doctor now. Off unless
 * N8N_WEBHOOK_URL is set. No name, note or measurement is sent. One event per patient, status and day.
 * Never throws and is not awaited by the route: a stopped n8n must not affect the patient's request.
 */
export async function emitReviewNeeded(s: PatientSummary, fetchFn: typeof fetch = fetch): Promise<boolean> {
  const url = process.env.N8N_WEBHOOK_URL;
  if (!url || !s.needsReview) return false;
  const key = `${s.id}|${s.status}|${s.redFlags7d}|${s.lastActivity}`;
  if (sent.has(key)) return false;
  sent.add(key);
  try {
    const res = await fetchFn(url, {
      method: "POST",
      headers: { "content-type": "application/json", "x-api-key": apiKey() ?? "" },
      body: JSON.stringify({ event: "patient.needs_review", patientId: s.id, status: s.status, trend: s.trend, redFlags7d: s.redFlags7d, url: portalUrl(s.id) }),
      signal: AbortSignal.timeout(3000),
    });
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    return true;
  } catch (e) {
    sent.delete(key); // the next share tries again
    console.warn(`[automation] review event not delivered: ${e instanceof Error ? e.message : "unknown"}`);
    return false;
  }
}
