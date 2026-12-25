import { CoachResponseSchema, type CoachRequest, type CoachResponse } from "@/contracts";
import { templateCoach } from "@/core/agent/coach-template";
import { mentionsRedFlag, RED_FLAG_REPLY } from "@/core/safety/redFlagText";

/** Client for /api/ai/coach. Never throws: offline it uses the same rules as the server. */
export async function askCoach(req: CoachRequest, forceOffline = false): Promise<CoachResponse> {
  if (req.message && mentionsRedFlag(req.message)) return { text: RED_FLAG_REPLY, actions: [], source: "template", reason: "red_flag" };
  if (!forceOffline) {
    try {
      const res = await fetch("/api/ai/coach", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(req) });
      const p = res.ok ? CoachResponseSchema.safeParse(await res.json()) : null;
      if (p?.success) return p.data;
    } catch { /* fall through */ }
  }
  return { ...templateCoach(req), source: "template", reason: "offline" };
}
