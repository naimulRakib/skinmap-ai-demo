import { ExplainRequestSchema } from "@/contracts";
import { getAiService } from "@/server/ai";
import { parseAiRequest } from "@/server/ai/route-helpers";

export const runtime = "nodejs";

export async function POST(req: Request) {
  const parsed = await parseAiRequest(req, ExplainRequestSchema);
  if (!parsed.ok) return parsed.res;
  return Response.json(await getAiService().explain(parsed.data));
}
