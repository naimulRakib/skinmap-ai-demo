import { CoachRequestSchema } from "@/contracts";
import { demoMode, isPremium, sessionUser } from "@/server/account/session";
import { getCoach } from "@/server/ai";
import { parseAiRequest } from "@/server/ai/route-helpers";

export const runtime = "nodejs";

export async function POST(req: Request) {
  const user = sessionUser(req);
  if (!isPremium(user) && !(demoMode() && user?.role !== "user")) return Response.json({ error: "premium_required" }, { status: 402 });
  const parsed = await parseAiRequest(req, CoachRequestSchema);
  if (!parsed.ok) return parsed.res;
  return Response.json(await getCoach()(parsed.data));
}
