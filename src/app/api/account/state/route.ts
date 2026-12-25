import { z } from "zod";
import { AccountStateSchema } from "@/contracts";
import { reply, requireUser } from "@/server/account/session";
import { one, run, tx } from "@/server/db";

export const runtime = "nodejs";
const MAX_BYTES = 1_000_000;
const Body = z.object({ rev: z.number().int().min(0), state: AccountStateSchema });
interface Row { rev: number; data: string }
const read = (id: string) => one<Row>("SELECT rev, data FROM user_state WHERE user_id = ?", id);

export async function GET(req: Request) {
  const u = requireUser(req);
  if (u instanceof Response) return u;
  const r = read(u.id);
  return reply({ rev: r?.rev ?? 0, state: r ? JSON.parse(r.data) : null });
}

/** Saves only on top of the revision the device last saw. 409 returns the newer copy, which the device merges and resends. */
export async function PUT(req: Request) {
  const u = requireUser(req);
  if (u instanceof Response) return u;
  const text = await req.text();
  if (text.length > MAX_BYTES) return reply({ error: "too_large" }, 413);
  let json: unknown;
  try { json = JSON.parse(text); } catch { return reply({ error: "bad_request" }, 400); }
  const b = Body.safeParse(json);
  if (!b.success) return reply({ error: "bad_request", fields: b.error.issues.slice(0, 5).map((i) => i.path.join(".")) }, 400);
  return tx(() => {
    const now = read(u.id);
    if ((now?.rev ?? 0) !== b.data.rev) return reply({ error: "conflict", rev: now?.rev ?? 0, state: now ? JSON.parse(now.data) : null }, 409);
    const rev = b.data.rev + 1;
    run("INSERT INTO user_state VALUES (?,?,?,?) ON CONFLICT(user_id) DO UPDATE SET rev = excluded.rev, data = excluded.data, updated_at = excluded.updated_at", u.id, rev, JSON.stringify(b.data.state), Date.now());
    return reply({ rev });
  });
}
