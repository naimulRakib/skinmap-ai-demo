import { z } from "zod";
import { SensorZone } from "./sensor.ts";

/** Output of services/vision. Camera-derived VISUAL indicators only: never pH/hydration/sebum. */

export const VisionQualitySchema = z.object({
  /** variance-of-Laplacian style sharpness; higher is sharper */
  blur: z.number().nonnegative(),
  /** mean luminance 0..255 */
  brightness: z.number().min(0).max(255),
  /** head pose in degrees */
  yaw: z.number(),
  pitch: z.number(),
  ok: z.boolean(),
  reasons: z.array(z.enum(["blurry", "too_dark", "too_bright", "off_angle", "too_far", "no_face"])),
});

export const AcneLesionSchema = z.object({
  /** normalised [x, y, w, h] in the submitted face image, 0..1 */
  bbox: z.tuple([z.number(), z.number(), z.number(), z.number()]),
  cls: z.enum(["comedone", "papule", "pustule", "nodule", "other"]),
  conf: z.number().min(0).max(1),
});

export const RegionMetricsSchema = z.object({
  name: SensorZone,
  /** mean a* (CIELAB) after colour normalisation, plus erythema proxy */
  rednessIdx: z.number(),
  spotCount: z.number().int().nonnegative(),
  spotAreaPct: z.number().min(0).max(100),
  /** specular-highlight ratio, 0..1 (visual oiliness, NOT sebum) */
  shineIdx: z.number().min(0).max(1),
  textureIdx: z.number().min(0),
  /** absent = acne model not run (never a fake empty list) */
  acneLesions: z.array(AcneLesionSchema).optional(),
  /** wrinkle pixels / region pixels, 0..1; absent = wrinkle model not run */
  wrinkleDensity: z.number().min(0).max(1).optional(),
  confidence: z.number().min(0).max(1),
});
export type RegionMetrics = z.infer<typeof RegionMetricsSchema>;

/** Which ML models contributed to a result. `experimental` models have not been validated and must not drive decisions. */
export const ModelInfoSchema = z.object({
  version: z.string(),
  experimental: z.boolean(),
});

export const VisionResultSchema = z.object({
  v: z.literal(1),
  ts: z.number().int(),
  quality: VisionQualitySchema,
  /** Individual Typology Angle in degrees; higher = lighter skin */
  ita: z.number(),
  toneGroup: z.object({
    fitzpatrick: z.number().int().min(1).max(6),
    monk: z.number().int().min(1).max(10),
  }),
  regions: z.array(RegionMetricsSchema),
  /** whole-face acne (all skin, not only the 5 display regions, which hold only ~1/3 of lesions); absent = model not run */
  faceAcne: z.object({ count: z.number().int().nonnegative(), lesions: z.array(AcneLesionSchema) }).optional(),
  /** "live" = real models, "cached" = replayed demo result */
  mode: z.enum(["live", "cached"]),
  /** present only for the learned models that actually ran (absent = classical features only) */
  models: z.object({ acne: ModelInfoSchema.optional(), wrinkle: ModelInfoSchema.optional() }).optional(),
});
export type VisionResult = z.infer<typeof VisionResultSchema>;
