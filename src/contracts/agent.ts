import { z } from "zod";
import { AiContextSchema, AI_FALLBACK_REASONS } from "./ai.ts";
import { SENSOR_ZONES } from "./sensor.ts";

/** Skin-care agent: weather, day schedule, coach (Claude) and cloud photo analysis. */

export const HHMM = z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/);

export const WeatherHourSchema = z.object({
  hour: z.number().int().min(0).max(23),
  tempC: z.number(),
  humidityPct: z.number().min(0).max(100),
  uv: z.number().min(0),
  rainPct: z.number().min(0).max(100),
});
export const WeatherSchema = z.object({
  cityId: z.string().max(20),
  /** "live" = Open-Meteo forecast, "dummy" = typical values for the month (always labelled in the UI) */
  source: z.enum(["live", "dummy"]),
  fetchedAt: z.number().int(),
  sunrise: HHMM,
  sunset: HHMM,
  hours: z.array(WeatherHourSchema).length(24),
});
export type Weather = z.infer<typeof WeatherSchema>;

export const AgentPrefsSchema = z.object({
  wake: HHMM,
  /** when the user leaves home; null = stays in */
  leave: HHMM.nullable(),
  sleep: HHMM,
  /** spends time outdoors during the day: sunscreen every 2 h */
  outdoor: z.boolean(),
});
export type AgentPrefs = z.infer<typeof AgentPrefsSchema>;

export const TASK_STATUS = ["done", "upcoming", "due", "missed"] as const;
export const CoachTaskSchema = z.object({
  id: z.string().max(60),
  time: HHMM,
  title: z.string().max(120),
  status: z.enum(TASK_STATUS),
});

export const CoachRequestSchema = z.object({
  /** null = "write today's plan" */
  message: z.string().min(1).max(500).nullable(),
  context: AiContextSchema,
  weather: WeatherSchema.nullable(),
  prefs: AgentPrefsSchema,
  tasks: z.array(CoachTaskSchema).max(40),
  now: HHMM,
});
export type CoachRequest = z.infer<typeof CoachRequestSchema>;

/** The only things the agent may change. Each one is validated again and shown to the user. */
export const CoachActionSchema = z.discriminatedUnion("type", [
  z.object({ type: z.literal("set_wake"), time: HHMM }),
  z.object({ type: z.literal("set_leave"), time: HHMM.nullable() }),
  z.object({ type: z.literal("set_sleep"), time: HHMM }),
  z.object({ type: z.literal("set_outdoor"), outdoor: z.boolean() }),
  z.object({ type: z.literal("add_reminder"), time: HHMM, text: z.string().min(1).max(80) }),
  z.object({ type: z.literal("move_task"), taskId: z.string().max(60), time: HHMM }),
]);
export type CoachAction = z.infer<typeof CoachActionSchema>;

export const CoachResponseSchema = z.object({
  text: z.string().min(1),
  actions: z.array(CoachActionSchema).max(5),
  source: z.enum(["claude", "template"]),
  reason: z.enum(AI_FALLBACK_REASONS).optional(),
  model: z.string().optional(),
});
export type CoachResponse = z.infer<typeof CoachResponseSchema>;

// ── cloud photo analysis ──────────────────────────────────────────────────
export const PHOTO_FINDINGS = ["acne", "dark_spots", "redness", "oily_shine", "dryness", "uneven_tone", "texture", "dark_circles"] as const;
export const PhotoFindingSchema = z.object({
  type: z.enum(PHOTO_FINDINGS),
  region: z.enum([...SENSOR_ZONES, "underEyes", "wholeFace"]),
  severity: z.enum(["mild", "moderate", "marked"]),
  confidence: z.enum(["low", "medium", "high"]),
  noteBn: z.string(),
});
/** What Claude returns. No length limits here: structured outputs do not support them (checked after parsing). */
export const PhotoOutputSchema = z.object({
  usable: z.boolean(),
  summaryBn: z.string(),
  findings: z.array(PhotoFindingSchema),
  tipsBn: z.array(z.string()),
  seeDermatologist: z.boolean(),
});
export const PhotoAnalysisSchema = PhotoOutputSchema.extend({
  /** "claude" = the photo was analysed by Claude; "local" = derived from the on-premise model's numbers */
  source: z.enum(["claude", "local"]),
  reason: z.enum(AI_FALLBACK_REASONS).optional(),
  model: z.string().optional(),
});
export type PhotoAnalysis = z.infer<typeof PhotoAnalysisSchema>;
