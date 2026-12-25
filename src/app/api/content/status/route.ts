import { demoMode, reply } from "@/server/account/session";
import { reviewStatus } from "@/server/review/items";

export const runtime = "nodejs";

/** GET /api/content/status : which routine products dermatologists have approved (ids only), for the badge in the app */
export async function GET() {
  const items = reviewStatus();
  return reply({
    demo: demoMode(),
    reviewedBlocks: items.filter((i) => i.kind === "product" && i.status === "reviewed").map((i) => i.id.slice("block:".length)),
    reviewed: items.filter((i) => i.status === "reviewed").length, total: items.length,
  });
}
