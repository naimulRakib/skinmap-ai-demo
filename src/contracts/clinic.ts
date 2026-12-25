import { z } from "zod";
import { DECISION_STATES } from "./ai.ts";

/**
 * Doctor-facing clinic API (/api/v1). Demo / hackathon grade: patients are either synthetic (generated, clearly
 * flagged) or a live app user who explicitly shared a snapshot. Face photos are never shared, only numbers.
 */

export const RED_FLAGS = ["swelling", "breathing", "bleeding", "rapidChange", "severePain"] as const;
export const PERIODS = ["morning", "evening"] as const;
export const DecisionStateSchema = z.enum(DECISION_STATES);

const isoDate = z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "YYYY-MM-DD");

export const SensorDaySchema = z.object({
  hydration: z.number().optional(),
  ph: z.number().optional(),
  tewl: z.number().optional(),
  erythema: z.number().optional(),
  sebum: z.number().optional(),
  source: z.enum(["ble", "sim"]),
});

export const ScanDaySchema = z.object({
  acneCount: z.number().int().nonnegative().optional(),
  rednessIdx: z.number(),
  ita: z.number(),
});

/** One patient-day: what they did, how they felt, what the probe/camera measured, and what the engine decided. */
export const DailyRecordSchema = z.object({
  date: isoDate,
  stepsPlanned: z.number().int().nonnegative(),
  stepsDone: z.array(z.string()),
  adherencePct: z.number().min(0).max(100),
  checkedIn: z.boolean(),
  irritation: z.number().int().min(0).max(3),
  redFlags: z.array(z.enum(RED_FLAGS)),
  note: z.string().max(200).nullable(),
  sensor: SensorDaySchema.optional(),
  scan: ScanDaySchema.optional(),
  decisionState: DecisionStateSchema,
  decisionReasons: z.array(z.string()),
});
export type DailyRecord = z.infer<typeof DailyRecordSchema>;

export const ClinicRoutineStepSchema = z.object({
  id: z.string(),
  blockId: z.string(),
  period: z.enum(PERIODS),
  addedBy: z.enum(["system", "doctor"]),
});
export type ClinicRoutineStep = z.infer<typeof ClinicRoutineStepSchema>;

export const PatientSchema = z.object({
  id: z.string(),
  displayName: z.string(),
  age: z.number().int().optional(),
  sex: z.enum(["F", "M"]).optional(),
  cityId: z.string(),
  skinTendency: z.enum(["oily", "dry", "combination", "normal", "unknown"]),
  mainConcern: z.string(),
  synthetic: z.boolean(),
  live: z.boolean(),
  /** shared by a demo persona, not a real person */
  demo: z.boolean().optional(),
  sharedAt: z.string().nullable(),
  routine: z.object({ steps: z.array(ClinicRoutineStepSchema), changedAt: isoDate }),
  days: z.array(DailyRecordSchema),
});
export type Patient = z.infer<typeof PatientSchema>;

export const RoutineChangeSchema = z.object({
  action: z.enum(["add", "remove", "pause"]),
  blockId: z.string().min(1).max(60),
  period: z.enum(PERIODS),
  note: z.string().max(200).optional(),
});
export type RoutineChange = z.infer<typeof RoutineChangeSchema>;

export const ConsultationCreateSchema = z.object({
  doctor: z.string().min(1).max(80),
  assessment: z.string().min(1).max(2000),
  plan: z.string().min(1).max(2000),
  /** plain-language message to the patient (shown in the app) */
  messageToPatient: z.string().max(1000).optional(),
  routineChanges: z.array(RoutineChangeSchema).max(10),
  followUpDays: z.number().int().min(1).max(90),
  aiAssisted: z.boolean(),
});
export const ConsultationSchema = ConsultationCreateSchema.extend({
  id: z.string(),
  patientId: z.string(),
  createdAt: z.string(),
  acceptedAt: z.string().nullable(),
});
export type Consultation = z.infer<typeof ConsultationSchema>;
export type ConsultationCreate = z.infer<typeof ConsultationCreateSchema>;

export const TREND = ["improving", "stable", "worsening", "unknown"] as const;

export const PatientSummarySchema = z.object({
  id: z.string(),
  displayName: z.string(),
  age: z.number().int().optional(),
  sex: z.enum(["F", "M"]).optional(),
  cityId: z.string(),
  skinTendency: PatientSchema.shape.skinTendency,
  mainConcern: z.string(),
  synthetic: z.boolean(),
  live: z.boolean(),
  sharedAt: z.string().nullable(),
  status: DecisionStateSchema,
  reasons: z.array(z.string()),
  daysTracked: z.number().int(),
  lastActivity: isoDate.nullable(),
  adherence7d: z.number(),
  redFlags7d: z.number().int(),
  trend: z.enum(TREND),
  /** symptom index per day for the last 14 days (lower is better); null = no data that day */
  spark: z.array(z.number().nullable()),
  consultations: z.number().int(),
  needsReview: z.boolean(),
});
export type PatientSummary = z.infer<typeof PatientSummarySchema>;

export const CohortStatsSchema = z.object({
  patients: z.number().int(),
  livePatients: z.number().int(),
  needsReview: z.number().int(),
  redFlags7d: z.number().int(),
  meanAdherence7d: z.number(),
  trendCounts: z.record(z.enum(TREND), z.number().int()),
  statusCounts: z.record(DecisionStateSchema, z.number().int()),
  /** cohort mean adherence per day, oldest first */
  adherenceSeries: z.array(z.object({ date: isoDate, mean: z.number().nullable() })),
  avgPh7d: z.number().nullable(),
  avgTewl7d: z.number().nullable(),
  /** mean change in acne count, first scan week vs last scan week, over patients with scans */
  acneChangeMean: z.number().nullable(),
  consultations: z.number().int(),
  generatedAt: z.string(),
});
export type CohortStats = z.infer<typeof CohortStatsSchema>;

/** What the patient app sends when the user taps "share with my doctor". Numbers only, no images. */
export const ShareRequestSchema = z.object({
  shareId: z.string().min(8).max(64),
  profile: z.object({
    displayName: z.string().min(1).max(60),
    skinTendency: PatientSchema.shape.skinTendency,
    mainConcern: z.string().max(120),
    cityId: z.string().max(40),
  }),
  routine: z.object({
    steps: z.array(z.object({ id: z.string().max(40), blockId: z.string().max(60), period: z.enum(PERIODS) })).max(20),
    changedAt: isoDate,
  }),
  checkIns: z
    .array(z.object({
      date: isoDate,
      completedStepIds: z.array(z.string().max(40)).max(20),
      irritationLevel: z.number().int().min(0).max(3),
      redFlags: z.array(z.enum(RED_FLAGS)),
      note: z.string().max(200).nullable(),
    }))
    .max(90),
  measurements: z
    .array(z.object({
      endedAt: z.number().int(),
      source: z.enum(["ble", "sim"]),
      hydrationAU: z.number(),
      ph: z.number().optional(),
      tewl: z.number().optional(),
      erythemaIndex: z.number().optional(),
      sebumUgCm2: z.number().optional(),
    }))
    .max(100),
  scans: z
    .array(z.object({ ts: z.number().int(), acneCount: z.number().int().nonnegative().optional(), rednessIdx: z.number(), ita: z.number() }))
    .max(40),
});
export type ShareRequest = z.infer<typeof ShareRequestSchema>;

export const DoctorBriefSchema = z.object({
  summary: z.string(),
  trendFindings: z.array(z.object({ finding: z.string(), evidence: z.string() })),
  concerns: z.array(z.string()),
  suggestedQuestions: z.array(z.string()),
  routineSuggestions: z.array(z.object({
    action: z.enum(["add", "remove", "pause"]),
    blockId: z.string(),
    period: z.enum(PERIODS),
    rationale: z.string(),
  })),
  referralNeeded: z.boolean(),
  confidence: z.enum(["low", "medium", "high"]),
  source: z.enum(["claude", "rules"]),
  model: z.string().optional(),
});
export type DoctorBrief = z.infer<typeof DoctorBriefSchema>;
