import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { StreamableHTTPClientTransport } from "@modelcontextprotocol/sdk/client/streamableHttp.js";
import { mkdtemp, rm } from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import type { PatientSummary } from "@/contracts";
import { sunAlert } from "@/core/agent/sun-alert";
import { dummyWeather } from "@/core/agent/weather";
import { validateText } from "@/core/safety/gate";
import { emitReviewNeeded } from "@/server/automation/events";
import { morningDigest, triage } from "@/server/automation/digest";
import { clinic } from "@/server/clinic/store";
import { GET as sun } from "@/app/api/automation/sun/route";
import { POST } from "@/app/api/mcp/route";

const ALL = { real: true, name: null };
let dir: string;
beforeAll(async () => {
  dir = await mkdtemp(path.join(os.tmpdir(), "mcp-"));
  vi.stubEnv("CLINIC_DATA_DIR", dir);
  vi.stubEnv("SKINMAP_DATASET_DIR", path.join(dir, "ds"));
  vi.stubEnv("DEMO_FORCE_OFFLINE", "true");
  vi.stubEnv("ANTHROPIC_API_KEY", "");
  vi.stubEnv("ANTHROPIC_AUTH_TOKEN", "");
  vi.stubEnv("CLINIC_API_KEY", "");
});
afterAll(async () => { vi.unstubAllEnvs(); await rm(dir, { recursive: true, force: true }); });

/** The official MCP client, talking to the route handler. */
async function connect(key = "demo-clinic-key") {
  const client = new Client({ name: "test", version: "1" });
  await client.connect(new StreamableHTTPClientTransport(new URL("http://x/api/mcp"), {
    requestInit: { headers: { authorization: `Bearer ${key}` } },
    fetch: async (url, init) => (init?.method === "POST" ? POST(new Request(url, init)) : new Response(null, { status: 405 })),
  }));
  const call = async (name: string, args: Record<string, unknown> = {}) => {
    const r = await client.callTool({ name, arguments: args });
    const text = (r.content as { text: string }[])[0].text;
    return { error: r.isError === true, text, data: r.isError ? null : JSON.parse(text) };
  };
  return { client, call };
}

describe("MCP server", () => {
  it("needs the key, and the browser's same-origin header is not enough", async () => {
    await expect(connect("wrong")).rejects.toThrow();
    expect((await POST(new Request("http://x/api/mcp", { method: "POST", headers: { "sec-fetch-site": "same-origin" }, body: "{}" }))).status).toBe(401);
  });

  it("offers read-only tools", async () => {
    const { tools } = await (await connect()).client.listTools();
    expect(tools).toHaveLength(7);
    expect(tools.every((t) => t.annotations?.readOnlyHint)).toBe(true);
  });

  it("gives the same patients as the portal, without names or notes", async () => {
    const { call } = await connect();
    const listed = await call("list_patients", { needs_review_only: false, limit: 50 });
    expect(listed.data.patients.map((p: { id: string }) => p.id)).toEqual((await triage(ALL)).map((p) => p.id));
    const all = await clinic.patients();
    const one = await Promise.all(all.map((p) => call("get_patient", { patient_id: p.id, days: 30 })));
    const text = listed.text + one.map((x) => x.text).join("");
    for (const p of all) {
      expect(text).not.toContain(p.displayName);
      for (const d of p.days) if (d.note) expect(text).not.toContain(d.note);
    }
    expect((await call("get_patient", { patient_id: "nobody" })).error).toBe(true);
  });

  it("plans a day, briefs the doctor and reports label counts", async () => {
    const { call } = await connect();
    const id = (await triage(ALL)).find((p) => p.status.startsWith("CORAL"))!.id;
    const plan = await call("plan_skin_day", { patient_id: id, outdoor: true });
    expect(plan.data.tasks.some((t: { kind: string }) => t.kind === "step")).toBe(true);
    expect(plan.data.weather).toBe("dummy");
    expect((await call("plan_skin_day")).data.tasks.length).toBeGreaterThan(3);
    expect((await call("get_doctor_brief", { patient_id: id })).data.source).toBe("rules");
    expect((await call("get_labeling_progress")).data.total).toBe(0);
    expect((await call("get_uv_forecast", { city: "atlantis" })).error).toBe(true);
  });

  it("safety check blocks claims and catches emergencies", async () => {
    const { call } = await connect();
    expect((await call("check_message_safety", { text: "আজ সানস্ক্রিন লাগাতে ভুলবেন না।" })).data).toMatchObject({ pass: true, urgent: false });
    expect((await call("check_message_safety", { text: "এই ক্রিম গ্যারান্টি দিয়ে দাগ সারাবে।" })).data.pass).toBe(false);
    expect((await call("check_message_safety", { text: "মুখ ফুলে গেছে" })).data).toMatchObject({ urgent: true });
  });
});

describe("automation", () => {
  it("sun messages: apply first, repeat every 2 hours, warn before strong sun, quiet at night, always safe text", () => {
    for (const month of [0, 5]) {
      const w = dummyWeather("dhaka", new Date(2026, month, 15));
      const day = Array.from({ length: 24 }, (_, h) => sunAlert(w, h));
      const kinds = day.flatMap((a) => (a ? [a.kind] : []));
      expect(kinds[0]).toBe("apply");
      expect(kinds.filter((k) => k === "apply")).toHaveLength(1);
      expect(kinds).toContain("reapply");
      expect(kinds.includes("peak")).toBe(month === 5);
      expect(day[2]).toBeNull();
      expect(day[21]).toBeNull();
      for (const a of day) if (a) expect(validateText(a.messageBn)).toEqual({ pass: true });
    }
  });

  it("sun route validates the hour and needs a key", async () => {
    const get = (q: string, h: Record<string, string> = { "x-api-key": "demo-clinic-key" }) => sun(new Request(`http://x/api/automation/sun${q}`, { headers: h }));
    expect((await get("?hour=2")).status).toBe(200);
    for (const bad of ["?hour=24", "?hour=", "?hour=x"]) expect((await get(bad)).status).toBe(400);
    expect((await get("", {})).status).toBe(401);
  });

  it("the digest has ids and links but no names", async () => {
    const d = await morningDigest(ALL);
    expect(d.needsReview).toBeGreaterThan(0);
    expect(d.messageBn).toContain(d.patients[0].url);
    for (const p of await clinic.patients()) expect(JSON.stringify(d)).not.toContain(p.displayName);
  });

  it("review event: once per state, no name, retried after a failure, off without a URL", async () => {
    const s = { ...(await triage(ALL)).find((p) => p.needsReview)!, id: "live-test" } as PatientSummary;
    const good = vi.fn(async () => new Response("{}")), bad = vi.fn(async () => { throw new Error("down"); });
    const warn = vi.spyOn(console, "warn").mockImplementation(() => {});
    expect(await emitReviewNeeded(s, good)).toBe(false);
    vi.stubEnv("N8N_WEBHOOK_URL", "http://n8n/webhook/x");
    expect(await emitReviewNeeded(s, bad)).toBe(false);
    expect(await emitReviewNeeded(s, good)).toBe(true);
    expect(await emitReviewNeeded(s, good)).toBe(false);
    expect(await emitReviewNeeded({ ...s, id: "live-ok", needsReview: false }, good)).toBe(false);
    expect(good).toHaveBeenCalledTimes(1);
    expect(JSON.stringify(good.mock.calls)).not.toContain(s.displayName);
    warn.mockRestore();
    vi.stubEnv("N8N_WEBHOOK_URL", "");
  });
});
