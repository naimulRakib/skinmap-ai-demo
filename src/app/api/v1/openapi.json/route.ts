import { z } from "zod";
import { CohortStatsSchema, ConsultationCreateSchema, ConsultationSchema, DailyRecordSchema, DoctorBriefSchema, PatientSummarySchema, ShareRequestSchema } from "@/contracts";

export const runtime = "nodejs";

const schema = (s: z.ZodType) => {
  const j = z.toJSONSchema(s) as Record<string, unknown>;
  delete j.$schema;
  return j;
};
const ref = (name: string) => ({ $ref: `#/components/schemas/${name}` });
const ok = (description: string, body: unknown) => ({ description, content: { "application/json": { schema: body } } });
const idParam = { name: "id", in: "path", required: true, schema: { type: "string" }, example: "p-nusrat" };

/** GET /api/v1/openapi.json : OpenAPI 3.1 description of the doctor API, generated from the shared zod contracts */
export async function GET() {
  return Response.json({
    openapi: "3.1.0",
    info: {
      title: "SkinMap AI doctor API (demo)",
      version: "1.0.0",
      description: "Patient tracking, statistics and decision support for dermatologists. Your own CLINIC_API_KEY also sees users who shared a consented snapshot; the demo key sees synthetic patients and demo personas only. Not for clinical use.",
    },
    servers: [{ url: "/" }],
    security: [{ apiKey: [] }],
    paths: {
      "/api/v1/patients": { get: { summary: "Triage-ordered patient list", parameters: [{ name: "status", in: "query", schema: { type: "string" } }, { name: "live", in: "query", schema: { type: "boolean" } }], responses: { 200: ok("Patients", { type: "object", properties: { count: { type: "integer" }, patients: { type: "array", items: ref("PatientSummary") } } }) } } },
      "/api/v1/patients/{id}": { get: { summary: "Profile, current status, latest day and routine", parameters: [idParam], responses: { 200: ok("Patient", { type: "object" }), 404: { description: "Not found" } } } },
      "/api/v1/patients/{id}/timeline": { get: { summary: "Day-by-day records", parameters: [idParam, { name: "days", in: "query", schema: { type: "integer", minimum: 1, maximum: 90, default: 30 } }], responses: { 200: ok("Timeline", { type: "object", properties: { days: { type: "array", items: ref("DailyRecord") } } }) } } },
      "/api/v1/patients/{id}/consultations": {
        get: { summary: "Consultation history", parameters: [idParam], responses: { 200: ok("Consultations", { type: "object", properties: { consultations: { type: "array", items: ref("Consultation") } } }) } },
        post: { summary: "Record a consultation (routine changes are applied)", parameters: [idParam], requestBody: { required: true, content: { "application/json": { schema: ref("ConsultationCreate") } } }, responses: { 201: ok("Created", { type: "object", properties: { consultation: ref("Consultation") } }), 400: { description: "Invalid" } } },
      },
      "/api/v1/patients/{id}/ai-brief": { post: { summary: "AI decision-support brief (Claude, or rule-based offline)", parameters: [idParam], responses: { 200: ok("Brief", { type: "object", properties: { brief: ref("DoctorBrief") } }) } } },
      "/api/v1/patients/{id}/advice": { get: { summary: "Latest consultation, as shown in the patient app", parameters: [idParam], responses: { 200: ok("Advice", { type: "object" }) } } },
      "/api/v1/consultations/{cid}/accept": { post: { summary: "Patient accepted the doctor's plan", parameters: [{ name: "cid", in: "path", required: true, schema: { type: "string" } }], responses: { 200: ok("Accepted", { type: "object" }) } } },
      "/api/v1/stats": { get: { summary: "Cohort statistics", responses: { 200: ok("Stats", { type: "object", properties: { stats: ref("CohortStats") } }) } } },
      "/api/v1/share": { post: { summary: "Patient app shares a consented snapshot (numbers only)", requestBody: { required: true, content: { "application/json": { schema: ref("ShareRequest") } } }, responses: { 201: ok("Shared", { type: "object" }) } }, delete: { summary: "Stop sharing: deletes the patient record and its consultations", requestBody: { required: true, content: { "application/json": { schema: { type: "object", required: ["shareId"], properties: { shareId: { type: "string" } } } } } }, responses: { 200: ok("Deleted", { type: "object" }) } } },
      "/api/v1/blocks": { get: { summary: "Routine building blocks", responses: { 200: ok("Blocks", { type: "object" }) } } },
    },
    components: {
      securitySchemes: { apiKey: { type: "apiKey", in: "header", name: "x-api-key" } },
      schemas: {
        PatientSummary: schema(PatientSummarySchema), DailyRecord: schema(DailyRecordSchema), Consultation: schema(ConsultationSchema),
        ConsultationCreate: schema(ConsultationCreateSchema), DoctorBrief: schema(DoctorBriefSchema), CohortStats: schema(CohortStatsSchema),
        ShareRequest: schema(ShareRequestSchema),
      },
    },
  });
}
