import { afterEach, describe, expect, it, vi } from "vitest";
import { VisionResultSchema } from "@/contracts";
import { analyzeFace, AnalyzeError, cachedVisionResult } from "./analyze";
import { POST } from "@/app/api/vision/analyze/route";

const pts = Array.from({ length: 478 }, (_, i) => ({ x: (i % 20) / 20, y: Math.floor(i / 20) / 24 }));
const blob = new Blob(["x"], { type: "image/jpeg" });

afterEach(() => vi.unstubAllGlobals());

describe("cached result", () => {
  it("satisfies the contract and is flagged cached", () => {
    const r = cachedVisionResult();
    expect(VisionResultSchema.safeParse(r).success).toBe(true);
    expect(r.mode).toBe("cached");
  });
});

describe("analyzeFace", () => {
  it("skips the network when forced offline", async () => {
    const f = vi.fn();
    vi.stubGlobal("fetch", f);
    expect((await analyzeFace(blob, pts, { forceOffline: true })).mode).toBe("cached");
    expect(f).not.toHaveBeenCalled();
  });
  it("falls back to cached when the service is unreachable or erroring", async () => {
    vi.stubGlobal("fetch", vi.fn().mockRejectedValue(new Error("down")));
    expect((await analyzeFace(blob, pts)).mode).toBe("cached");
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue(new Response("{}", { status: 503 })));
    expect((await analyzeFace(blob, pts)).mode).toBe("cached");
  });
  it("falls back when the service answers with an invalid body", async () => {
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue(Response.json({ nope: true })));
    expect((await analyzeFace(blob, pts)).mode).toBe("cached");
  });
  it("surfaces 422 (unusable image) instead of hiding it behind cached data", async () => {
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue(new Response("{}", { status: 422 })));
    await expect(analyzeFace(blob, pts)).rejects.toBeInstanceOf(AnalyzeError);
  });
  it("returns the live result and sends image + landmarks", async () => {
    const live = { ...cachedVisionResult(), mode: "live" as const };
    const f = vi.fn().mockResolvedValue(Response.json(live));
    vi.stubGlobal("fetch", f);
    expect((await analyzeFace(blob, pts)).mode).toBe("live");
    const body = f.mock.calls[0][1].body as FormData;
    expect(body.get("image")).toBeInstanceOf(Blob);
    expect(JSON.parse(body.get("landmarks") as string)).toHaveLength(478);
  });
});

describe("POST /api/vision/analyze", () => {
  const req = (fields: Record<string, string | Blob>) => {
    const fd = new FormData();
    for (const [k, v] of Object.entries(fields)) fd.set(k, v, ...(v instanceof Blob ? ["f.jpg"] : []) as []);
    return new Request("http://x/api/vision/analyze", { method: "POST", body: fd });
  };
  const good = { image: blob, landmarks: "[]" };

  it("rejects malformed requests", async () => {
    expect((await POST(req({ landmarks: "[]" }))).status).toBe(400);
    expect((await POST(req({ image: blob }))).status).toBe(400);
  });
  it("returns 503 when the vision service is down", async () => {
    vi.stubGlobal("fetch", vi.fn().mockRejectedValue(new Error("ECONNREFUSED")));
    expect((await POST(req(good))).status).toBe(503);
  });
  it("passes through a valid upstream result", async () => {
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue(Response.json({ ...cachedVisionResult(), mode: "live" })));
    const res = await POST(req(good));
    expect(res.status).toBe(200);
    expect((await res.json()).mode).toBe("live");
  });
  it("rejects an upstream body that breaks the contract (502) and forwards 422", async () => {
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue(Response.json({ junk: 1 })));
    expect((await POST(req(good))).status).toBe(502);
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue(new Response("bad", { status: 422 })));
    expect((await POST(req(good))).status).toBe(422);
  });
});
