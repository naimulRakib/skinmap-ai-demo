import { z } from "zod";
import { reply, requireUser } from "@/server/account/session";
import { run } from "@/server/db";
import { APPROVALS_NEEDED, REVIEW_ITEMS, reviewStatus, versionOf } from "@/server/review/items";

export const runtime = "nodejs";

export async function GET(req: Request) {
  const u = requireUser(req, "doctor", "admin");
  if (u instanceof Response) return u;
  return reply({ needed: APPROVALS_NEEDED, me: u.id, canReview: u.role === "doctor" && !u.demo, items: reviewStatus() });
}

const Body = z.object({ itemId: z.string().max(80), version: z.string().max(20), verdict: z.enum(["approved", "changes"]), comment: z.string().trim().max(1000) })
  .refine((b) => b.verdict === "approved" || b.comment.length > 0, { path: ["comment"], message: "say what should change" });

/** Only a real, admin-checked doctor account can approve medical content. */
export async function POST(req: Request) {
  const u = requireUser(req, "doctor");
  if (u instanceof Response) return u;
  if (u.demo) return reply({ error: "forbidden" }, 403);
  const b = Body.safeParse(await req.json().catch(() => null));
  if (!b.success) return reply({ error: "bad_request" }, 400);
  const item = REVIEW_ITEMS.find((i) => i.id === b.data.itemId);
  if (!item) return reply({ error: "not_found" }, 404);
  if (versionOf(item) !== b.data.version) return reply({ error: "changed" }, 409); // approve what you read, not what replaced it
  run("INSERT INTO reviews VALUES (?,?,?,?,?,?) ON CONFLICT(item_id, version, reviewer_id) DO UPDATE SET verdict = excluded.verdict, comment = excluded.comment, created_at = excluded.created_at",
    item.id, b.data.version, u.id, b.data.verdict, b.data.comment, Date.now());
  return reply({ items: reviewStatus() });
}
