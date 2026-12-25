import { demoMode, demoUser, reply, sameOrigin, startSession } from "@/server/account/session";

export const runtime = "nodejs";

/** One-click demo doctor / demo expert. Exists only with SKINMAP_DEMO=true and only sees demo data. */
export async function POST(req: Request) {
  if (!demoMode()) return reply({ error: "not_found" }, 404);
  if (!sameOrigin(req)) return reply({ error: "forbidden" }, 403);
  const { role } = (await req.json().catch(() => ({}))) as { role?: unknown };
  if (role !== "doctor" && role !== "expert") return reply({ error: "bad_request" }, 400);
  return reply({ ok: true }, 200, { "set-cookie": startSession(demoUser(role)) });
}
