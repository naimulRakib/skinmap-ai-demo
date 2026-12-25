import { z } from "zod";

/** Expert labelling of consented Bangladeshi face photos: the data a locally valid acne model needs. */

export const LESION_CLASSES = ["comedone", "papule", "pustule", "nodule", "pih", "melasma", "other"] as const;
export type LesionClass = (typeof LESION_CLASSES)[number];
/** what the acne detector is trained on; pigment marks are kept for a later model */
export const ACNE_CLASSES: readonly LesionClass[] = ["comedone", "papule", "pustule", "nodule"];

/** Circle: x, y in 0..1 of image width / height, r in 0..1 of image WIDTH. */
export const LesionSchema = z.object({
  x: z.number().min(0).max(1),
  y: z.number().min(0).max(1),
  r: z.number().min(0.002).max(0.25),
  cls: z.enum(LESION_CLASSES),
});
export type Lesion = z.infer<typeof LesionSchema>;

export const LabelInputSchema = z.object({
  usable: z.boolean(),
  /** 0 clear, 1 mild, 2 moderate, 3 severe */
  severity: z.number().int().min(0).max(3),
  fitzpatrick: z.number().int().min(1).max(6),
  lesions: z.array(LesionSchema).max(300),
  note: z.string().max(300).default(""),
});
export type LabelInput = z.infer<typeof LabelInputSchema>;
export const ExpertLabelSchema = LabelInputSchema.extend({ expertId: z.string(), labeledAt: z.string() });
export type ExpertLabel = z.infer<typeof ExpertLabelSchema>;

export const DIVISIONS = ["dhaka", "chattogram", "rajshahi", "khulna", "barishal", "sylhet", "rangpur", "mymensingh"] as const;
export const TRAINING_CONSENT_VERSION = "training-v1" as const;

/** Sent by the app next to the photo. Every consent flag must be literally true. */
export const ContributionMetaSchema = z.object({
  consentVersion: z.literal(TRAINING_CONSENT_VERSION),
  isAdult: z.literal(true),
  agreed: z.literal(true),
  /** random id kept on the device; keeps one person's photos in one split */
  contributorId: z.string().regex(/^[a-z0-9-]{8,40}$/),
  division: z.enum(DIVISIONS),
  ageBand: z.enum(["18-24", "25-34", "35-44", "45+"]),
  /** forehead-to-chin height as a fraction of the image height (for scale normalisation) */
  faceHeight: z.number().min(0.1).max(1),
  /** suggestions from the on-premise detector */
  aiLesions: z.array(LesionSchema).max(300),
});
export type ContributionMeta = z.infer<typeof ContributionMetaSchema>;

export const SAMPLE_STATUS = ["needs_first", "needs_second", "disputed", "ready", "rejected"] as const;
export type SampleStatus = (typeof SAMPLE_STATUS)[number];
/** What an expert sees: never the other experts' labels (blind labelling), never the contributor id. */
export interface SampleView {
  id: string;
  synthetic: boolean;
  createdAt: string;
  division: string;
  ageBand: string;
  status: SampleStatus;
  labelCount: number;
  aiLesions: Lesion[];
  myLabel: ExpertLabel | null;
}
export interface LabelingStats {
  /** counts of drawn demo faces, not of people */
  synthetic: boolean;
  total: number;
  byStatus: Record<SampleStatus, number>;
  /** ready images per Fitzpatrick type 1..6: shows which skin tones are missing */
  byFitzpatrick: number[];
  contributors: number;
  /** people (not photos) with at least one ready photo, per split and per Fitzpatrick type */
  readyPeople: { train: number; val: number; test: number; byTone: number[] };
}
