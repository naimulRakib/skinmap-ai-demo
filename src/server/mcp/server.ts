import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { z } from "zod";
import { HHMM } from "@/contracts";
import { buildInitialRoutine, getBlock } from "@/core/routine/builder";
import { buildSchedule } from "@/core/agent/schedule";
import { toHHMM } from "@/core/agent/time";
import { peakUv, uvLevel, uvWindow } from "@/core/agent/weather";
import { validateText } from "@/core/safety/gate";
import { mentionsRedFlag, RED_FLAG_REPLY } from "@/core/safety/redFlagText";
import type { RoutineStep } from "@/db/schema";
import { BANGLADESH_CITIES } from "@/lib/constants";
import { getDoctorAi } from "@/server/ai";
import { createRateLimiter } from "@/server/ai/ratelimit";
import { portalUrl, triage } from "@/server/automation/digest";
import { visiblePatient, type Viewer } from "@/server/clinic/http";
import { clinic } from "@/server/clinic/store";
import { summarize } from "@/server/clinic/stats";
import { labeling } from "@/server/labeling/store";
import { getWeather } from "@/server/weather/service";

/**
 * SkinMap as MCP tools, on the app's real data and rules. Every tool only reads: an AI client can look, plan and draft,
 * but only a doctor in the portal can change a patient's routine. Names and free-text notes are left out, because the
 * client is usually a cloud model.
 */
const CITY_IDS = BANGLADESH_CITIES.map((c) => c.id) as [string, ...string[]];
const city = z.enum(CITY_IDS).default("dhaka");
const patientId = z.string().min(1).max(64).describe("Patient id from list_patients");
const briefs = createRateLimiter({ limit: 20, windowMs: 10 * 60_000 }); // each brief can be a paid Gemini call

const ok = (data: unknown) => ({ content: [{ type: "text" as const, text: JSON.stringify(data) }] });
const fail = (text: string) => ({ isError: true, content: [{ type: "text" as const, text }] });
const NOT_FOUND = "No patient with this id. Call list_patients for valid ids.";

/** Calendar day in Bangladesh */
const dhakaDay = () => new Date(Date.now() + 6 * 3_600_000).toISOString().slice(0, 10);

export function createMcpServer(viewer: Viewer) {
  const server = new McpServer({ name: "skinmap", version: "1.0.0" }, {
    instructions: "SkinMap: skin-care tracking in Bangladesh. Values are wellness indicators, never a diagnosis. Patients marked synthetic are generated. Run any Bengali text meant for a patient through check_message_safety before it is sent.",
  });
  const read = { readOnlyHint: true, destructiveHint: false, openWorldHint: false };

  server.registerTool("list_patients", {
    description: "Patients in triage order (most urgent first): status, 7-day adherence, red flags and trend.",
    inputSchema: { needs_review_only: z.boolean().default(true), limit: z.number().int().min(1).max(50).default(10) },
    annotations: read,
  }, async ({ needs_review_only, limit }) => {
    const all = (await triage(viewer)).filter((p) => !needs_review_only || p.needsReview);
    return ok({
      total: all.length,
      patients: all.slice(0, limit).map((p) => ({ id: p.id, synthetic: p.synthetic, status: p.status, trend: p.trend, adherence7d: p.adherence7d, redFlags7d: p.redFlags7d, mainConcern: p.mainConcern, lastActivity: p.lastActivity, needsReview: p.needsReview, portal: portalUrl(p.id) })),
    });
  });

  server.registerTool("get_patient", {
    description: "One patient's routine and day-by-day record: adherence, irritation (0-3), red flags, probe and camera values, engine decision.",
    inputSchema: { patient_id: patientId, days: z.number().int().min(1).max(30).default(14) },
    annotations: read,
  }, async ({ patient_id, days }) => {
    const p = await visiblePatient(viewer, patient_id);
    if (!p) return fail(NOT_FOUND);
    const s = summarize(p, await clinic.consultations(p.id));
    return ok({
      id: p.id, synthetic: p.synthetic, skinTendency: p.skinTendency, mainConcern: p.mainConcern, status: s.status, trend: s.trend, adherence7d: s.adherence7d,
      routine: p.routine.steps.map((x) => ({ period: x.period, product: getBlock(x.blockId)?.nameEn ?? x.blockId, addedBy: x.addedBy })),
      days: p.days.slice(-days).map((d) => ({ date: d.date, adherencePct: d.adherencePct, checkedIn: d.checkedIn, irritation: d.irritation, redFlags: d.redFlags, sensor: d.sensor, scan: d.scan, decisionState: d.decisionState })),
    });
  });

  server.registerTool("get_doctor_brief", {
    description: "Decision-support brief for the doctor: findings with evidence, concerns, questions to ask. source says whether Gemini or fixed rules wrote it.",
    inputSchema: { patient_id: patientId },
    annotations: { ...read, openWorldHint: true },
  }, async ({ patient_id }) => {
    const p = await visiblePatient(viewer, patient_id);
    if (!p) return fail(NOT_FOUND);
    if (!briefs.take("brief")) return fail("Too many briefs. Try again in 10 minutes.");
    return ok({ ...(await getDoctorAi().brief(p, summarize(p, await clinic.consultations(p.id)))), notice: "Decision support only. The treating doctor decides." });
  });

  server.registerTool("get_uv_forecast", {
    description: "Today's hourly UV, temperature and humidity for a Bangladeshi city. source 'dummy' means the live forecast was unavailable and these are typical values.",
    inputSchema: { city },
    annotations: { ...read, openWorldHint: true },
  }, async (a) => {
    const w = await getWeather(a.city);
    const peak = peakUv(w);
    return ok({ city: w.cityId, source: w.source, peak: { hour: peak.hour, uv: peak.uv, level: uvLevel(peak.uv) }, sunscreenHours: uvWindow(w, 3), hours: w.hours });
  });

  server.registerTool("plan_skin_day", {
    description: "The app's rule-based day plan: when to do each routine step, sunscreen repeats from today's UV, and steps to skip today. Uses a patient's routine, or the basic routine without patient_id.",
    inputSchema: {
      patient_id: patientId.optional(), city: z.enum(CITY_IDS).optional().describe("Defaults to the patient's city, else dhaka"),
      wake: HHMM.default("07:00"), leave: HHMM.nullable().default("09:00").describe("When they leave home; null = stays in"), sleep: HHMM.default("23:00"), outdoor: z.boolean().default(false),
    },
    annotations: { ...read, openWorldHint: true },
  }, async (a) => {
    let { morning, evening } = buildInitialRoutine();
    let holdActives = false, home = "dhaka";
    if (a.patient_id) {
      const p = await visiblePatient(viewer, a.patient_id);
      if (!p) return fail(NOT_FOUND);
      const steps = (period: "morning" | "evening") => p.routine.steps.filter((s) => s.period === period).flatMap((s, i): RoutineStep[] => {
        const b = getBlock(s.blockId);
        return b ? [{ id: s.id, blockId: b.id, nameBn: b.nameBn, whyBn: b.whyBn, order: i + 1, contentSource: b.source, contentStatus: b.status }] : [];
      });
      morning = steps("morning");
      evening = steps("evening");
      holdActives = summarize(p, []).status.startsWith("CORAL");
      home = p.cityId;
    }
    const now = new Date();
    const weather = await getWeather(a.city ?? home);
    const day = buildSchedule({
      plan: { id: "mcp", profileId: "mcp", morningSteps: morning, eveningSteps: evening, createdAt: now, changedAt: now, source: "rule-derived", isFrozen: false },
      prefs: { wake: a.wake, leave: a.leave, sleep: a.sleep, outdoor: a.outdoor },
      weather, premium: true, day: dhakaDay(), nowMin: 0, doneStepIds: [], doneTaskIds: [], moved: {}, custom: [], holdActives,
    });
    return ok({
      city: weather.cityId, weather: weather.source,
      tasks: day.tasks.map((t) => ({ time: toHHMM(t.at), kind: t.kind, title: t.title, body: t.body })),
      skipToday: day.held.map((h) => ({ product: h.step.nameBn, reason: h.reason })),
    });
  });

  server.registerTool("check_message_safety", {
    description: "Checks a Bengali message for a patient: no diagnosis, cure or prescription claims, mostly Bengali, at most 500 characters. Only send it when pass is true. When urgent is true, send emergencyReply instead.",
    inputSchema: { text: z.string().max(4000) },
    annotations: read,
  }, async ({ text }) => {
    const urgent = mentionsRedFlag(text);
    return ok({ ...validateText(text), urgent, ...(urgent && { emergencyReply: RED_FLAG_REPLY }) });
  });

  server.registerTool("get_labeling_progress", {
    description: "Progress of the expert-labelled Bangladeshi skin dataset: photos per status, contributors, and ready photos per Fitzpatrick skin type 1-6. synthetic=true means drawn demo faces, not people. Counts only, no photos.",
    annotations: read,
  }, async () => ok((await labeling.list("mcp", !viewer.real)).stats));

  server.registerPrompt("clinic_round", { description: "Prepare the doctor's morning round from today's triage list" }, () => ({
    messages: [{ role: "user", content: { type: "text", text: "Prepare my morning round. List the patients who need review, open the record of the three most urgent, and for each give: what changed, the evidence (dates and values), and one question to ask. Say which values are missing. Do not diagnose." } }],
  }));
  return server;
}
