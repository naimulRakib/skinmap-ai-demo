import { z } from "zod";

/** Fused view of camera + probe + weather + check-ins. Input to the decision engine and to Claude. */

export const MetricSourceSchema = z.enum(["sensor", "camera", "fused", "simulated", "self_report"]);
export type MetricSource = z.infer<typeof MetricSourceSchema>;

export const SkinMetricSchema = z.object({
  /** 0..100, higher = more of the thing named by the metric key */
  value: z.number().min(0).max(100),
  level: z.enum(["low", "normal", "elevated"]),
  confidence: z.number().min(0).max(1),
  source: MetricSourceSchema,
});
export type SkinMetric = z.infer<typeof SkinMetricSchema>;

export const SkinStateSchema = z.object({
  v: z.literal(1),
  ts: z.number().int(),
  hydration: SkinMetricSchema.optional(),
  /** barrier stress: high TEWL and/or alkaline pH */
  barrierStress: SkinMetricSchema.optional(),
  oiliness: SkinMetricSchema.optional(),
  sensitivity: SkinMetricSchema.optional(),
  pigmentation: SkinMetricSchema.optional(),
  acneLoad: SkinMetricSchema.optional(),
  environment: z
    .object({
      tempC: z.number(),
      humidityPct: z.number(),
      uvIndex: z.number().optional(),
    })
    .optional(),
  sources: z.array(MetricSourceSchema),
  /** overall 0..1 */
  confidence: z.number().min(0).max(1),
});
export type SkinState = z.infer<typeof SkinStateSchema>;
