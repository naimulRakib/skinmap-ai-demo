import { z } from "zod";
import { AgentPrefsSchema, HHMM } from "./agent.ts";
import { RED_FLAGS } from "./clinic.ts";

export const ROLES = ["user", "doctor", "expert", "admin"] as const;
export type Role = (typeof ROLES)[number];

/** Normalises what a person types: an email, or a Bangladeshi mobile number as 01XXXXXXXXX. null = neither. */
export function normalizeLogin(raw: string): string | null {
  const s = raw.trim().toLowerCase().replace(/[০-৯]/g, (d) => String("০১২৩৪৫৬৭৮৯".indexOf(d)));
  const phone = s.replace(/[\s-]/g, "").replace(/^(\+?88)(?=01)/, "");
  if (/^01[3-9]\d{8}$/.test(phone)) return phone;
  return /^[^\s@<>"]+@[^\s@<>"]+\.[^\s@<>"]{2,}$/.test(s) && s.length <= 120 ? s : null;
}
const Login = z.string().max(140).transform((s, ctx) => {
  const v = normalizeLogin(s);
  if (!v) ctx.addIssue({ code: "custom", message: "login" });
  return v ?? "";
});
export const PASSWORD_MIN = 8;
const Password = z.string().min(PASSWORD_MIN).max(200);

export const RegisterSchema = z.object({
  login: Login,
  name: z.string().trim().min(2).max(60),
  password: Password,
  role: z.enum(["user", "doctor", "expert"]).default("user"),
  /** BMDC registration number, checked by the admin before a doctor or expert gets in */
  license: z.string().trim().min(3).max(40).optional(),
  /** health data is stored on the server: must be literally agreed to */
  agreed: z.literal(true),
}).refine((r) => r.role === "user" || !!r.license, { path: ["license"], message: "license" });
export const LoginSchema = z.object({ login: Login, password: z.string().min(1).max(200) });
export const PasswordChangeSchema = z.object({ current: z.string().max(200), next: Password });

export interface SessionUser {
  id: string;
  name: string;
  login: string;
  role: Role;
  /** the built-in accounts of the demo: they only ever see demo data */
  demo: boolean;
  premiumUntil: number;
}

/** What GET /api/account/me returns. */
export interface MeResponse {
  user: SessionUser | null;
  /** SKINMAP_DEMO=true: personas, demo portal logins and the demo premium unlock exist */
  demo: boolean;
  /** revision of the saved copy on the server, 0 = nothing saved yet */
  rev: number;
  payments: boolean;
  /** the payment page is the local stand-in: no real money */
  paymentsSimulated: boolean;
  vapidKey: string | null;
}

const day = z.string().regex(/^\d{4}-\d{2}-\d{2}$/);
const stepIds = z.array(z.string().max(60)).max(40);
export const OwnProfileSchema = z.object({
  id: z.string().max(64),
  displayName: z.string().min(1).max(60),
  mainConcern: z.string().max(120),
  concern: z.string().max(20).optional(),
  gentleOnly: z.boolean().optional(),
  skinTendency: z.enum(["oily", "dry", "combination", "normal", "unknown"]),
  currentProducts: z.array(z.string().max(80)).max(20),
  sunscreenHabit: z.enum(["daily", "sometimes", "rarely", "never"]),
  cityId: z.string().max(40),
  createdAt: z.coerce.string(),
  updatedAt: z.coerce.string(),
  routineChangedAt: z.string().optional(),
  isSynthetic: z.literal(false),
});

/**
 * A signed-in user's saved copy: everything the app keeps on the device. The parts the server itself reads (reminders)
 * are validated; measurements and scans are only stored and handed back.
 */
export const AccountStateSchema = z.object({
  v: z.literal(1),
  profile: OwnProfileSchema,
  consent: z.looseObject({}).nullable(),
  agent: z.object({
    prefs: AgentPrefsSchema,
    notifications: z.boolean(),
    custom: z.array(z.object({ id: z.string().max(40), time: HHMM, text: z.string().max(80) })).max(20),
    today: z.object({
      day: z.string().max(10),
      doneTasks: z.array(z.string().max(60)).max(200),
      moved: z.record(z.string().max(60), z.number().int().min(0).max(1439)),
      notified: z.array(z.string().max(70)).max(400),
      plan: z.object({ text: z.string().max(2000), source: z.enum(["claude", "template"]) }).nullable(),
    }),
    cloudPhotoConsent: z.string().max(40).nullable(),
    contributorId: z.string().max(40).nullable(),
    contributions: z.array(z.object({ id: z.string().max(40), token: z.string().max(80), at: z.string().max(40) })).max(200),
  }),
  ticks: z.record(day, stepIds),
  reports: z.record(day, z.object({ profileId: z.string().max(64), irritationLevel: z.number().int().min(0).max(3), redFlags: z.array(z.enum(RED_FLAGS)), note: z.string().max(2000).nullable() })),
  measurements: z.array(z.looseObject({ id: z.string().max(80).optional(), endedAt: z.number() })).max(50),
  scans: z.array(z.looseObject({ ts: z.number() })).max(20),
  clinic: z.object({
    shareId: z.string().max(64).nullable(), patientId: z.string().max(64).nullable(), sharedAt: z.string().max(40).nullable(),
    acceptedIds: z.array(z.string().max(40)).max(200),
    acceptedChanges: z.array(z.object({ action: z.enum(["add", "remove", "pause"]), blockId: z.string().max(60), period: z.enum(["morning", "evening"]) })).max(200),
    doctorChangedAt: z.string().max(40).nullable(),
  }),
  /** the decision engine asked to rest the active ingredients: reminders must not ask for them */
  hold: z.boolean(),
});
export type AccountState = z.infer<typeof AccountStateSchema>;
