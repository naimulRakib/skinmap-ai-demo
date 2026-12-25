import { CoachRequestSchema } from "@/contracts";
import { getCoach } from "@/server/ai";
import { parseAiRequest } from "@/server/ai/route-helpers";

export const runtime = "nodejs";

export async function POST(req: Request) {
  const parsed = await parseAiRequest(req, CoachRequestSchema);
  if (!parsed.ok) return parsed.res;
  return Response.json(await getCoach()(parsed.data));
}
