import { z } from "zod";
import { reply, requireUser } from "@/server/account/session";
import { run, tx } from "@/server/db";
import { allowedEndpoint } from "@/server/push/send";

export const runtime = "nodejs";
const Sub = z.object({ endpoint: z.string().max(1000), keys: z.object({ p256dh: z.string().regex(/^[\w-]{80,100}$/), auth: z.string().regex(/^[\w-]{20,30}$/) }) });

/** Registers this browser for reminders. The server will send requests to `endpoint`, so only the browsers' own push services are accepted. */
export async function POST(req: Request) {
  const u = requireUser(req);
  if (u instanceof Response) return u;
  const b = Sub.safeParse(await req.json().catch(() => null));
  if (!b.success || !allowedEndpoint(b.data.endpoint)) return reply({ error: "bad_request" }, 400);
  tx(() => {
    run("INSERT INTO push_subs VALUES (?,?,?,?,?) ON CONFLICT(endpoint) DO UPDATE SET user_id = excluded.user_id, p256dh = excluded.p256dh, auth = excluded.auth", b.data.endpoint, u.id, b.data.keys.p256dh, b.data.keys.auth, Date.now());
    run("DELETE FROM push_subs WHERE user_id = ? AND endpoint NOT IN (SELECT endpoint FROM push_subs WHERE user_id = ? ORDER BY created_at DESC LIMIT 10)", u.id, u.id);
  });
  return reply({ ok: true }, 201);
}

export async function DELETE(req: Request) {
  const u = requireUser(req);
  if (u instanceof Response) return u;
  const { endpoint } = (await req.json().catch(() => ({}))) as { endpoint?: unknown };
  return reply({ deleted: typeof endpoint === "string" ? run("DELETE FROM push_subs WHERE endpoint = ? AND user_id = ?", endpoint, u.id) : 0 });
}
