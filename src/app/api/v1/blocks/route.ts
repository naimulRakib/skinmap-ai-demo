import { ROUTINE_BLOCKS } from "@/core/routine/builder";
import { staff, json } from "@/server/clinic/http";

export const runtime = "nodejs";

/** GET /api/v1/blocks : routine building blocks a doctor can add, remove or pause */
export async function GET(req: Request) {
  const who = staff(req);
  if (who instanceof Response) return who;
  return json({
    blocks: ROUTINE_BLOCKS.map((b) => ({ id: b.id, nameEn: b.nameEn, nameBn: b.nameBn, category: b.category, periods: b.periods, whyEn: b.whyEn, status: b.status })),
  });
}
