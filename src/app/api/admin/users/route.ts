import { randomBytes } from "node:crypto";
import { z } from "zod";
import { hashPassword, reply, requireUser, type UserRow } from "@/server/account/session";
import { all, one, run } from "@/server/db";
import { normalizeLogin } from "@/contracts";

export const runtime = "nodejs";

const view = (u: UserRow) => ({ id: u.id, login: u.login, name: u.name, role: u.role, status: u.status, license: u.license, premiumUntil: u.premium_until, createdAt: u.created_at });

/** Staff and applicants are listed. An ordinary user only appears when looked up by their exact email or number. */
export async function GET(req: Request) {
  const u = requireUser(req, "admin");
  if (u instanceof Response) return u;
  const q = new URL(req.url).searchParams.get("login");
  if (q !== null) {
    const login = normalizeLogin(q);
    return reply({ users: (login ? all<UserRow>("SELECT * FROM users WHERE login = ? AND demo = 0", login) : []).map(view) });
  }
  const n = (sql: string) => one<{ n: number }>(sql)!.n;
  return reply({
    users: all<UserRow>("SELECT * FROM users WHERE role <> 'user' AND demo = 0 ORDER BY status = 'pending' DESC, created_at DESC LIMIT 200").map(view),
    counts: {
      users: n("SELECT COUNT(*) n FROM users WHERE role = 'user'"), devices: n("SELECT COUNT(*) n FROM push_subs"),
      paid: n("SELECT COUNT(*) n FROM payments WHERE status = 'paid'"), unclear: n(`SELECT COUNT(*) n FROM payments WHERE status = 'executing' AND created_at < ${Date.now() - 600_000}`),
    },
  });
}

const Action = z.discriminatedUnion("action", [
  z.object({ id: z.string(), action: z.enum(["approve", "block"]) }),
  z.object({ id: z.string(), action: z.literal("premium"), days: z.number().int().min(1).max(366) }),
  z.object({ id: z.string(), action: z.literal("reset-password") }),
]);

export async function POST(req: Request) {
  const me = requireUser(req, "admin");
  if (me instanceof Response) return me;
  const b = Action.safeParse(await req.json().catch(() => null));
  if (!b.success) return reply({ error: "bad_request" }, 400);
  const u = one<UserRow>("SELECT * FROM users WHERE id = ? AND demo = 0", b.data.id);
  if (!u) return reply({ error: "not_found" }, 404);
  if (u.id === me.id) return reply({ error: "self" }, 400); // nobody locks themselves out by accident
  switch (b.data.action) {
    case "approve": run("UPDATE users SET status = 'active' WHERE id = ?", u.id); break;
    case "block":
      run("UPDATE users SET status = 'blocked' WHERE id = ?", u.id);
      run("DELETE FROM sessions WHERE user_id = ?", u.id);
      break;
    case "premium": run("UPDATE users SET premium_until = MAX(premium_until, ?) + ? WHERE id = ?", Date.now(), b.data.days * 86_400_000, u.id); break;
    case "reset-password": {
      const password = randomBytes(9).toString("base64url");
      run("UPDATE users SET pass_hash = ? WHERE id = ?", await hashPassword(password), u.id);
      run("DELETE FROM sessions WHERE user_id = ?", u.id);
      return reply({ password }); // shown to the admin once, to pass on after checking who is asking
    }
  }
  return reply({ user: view(one<UserRow>("SELECT * FROM users WHERE id = ?", u.id)!) });
}
