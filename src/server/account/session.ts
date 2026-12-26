import { createHash, randomBytes, randomUUID, scrypt, timingSafeEqual, type ScryptOptions } from "node:crypto";
import type { Role, SessionUser } from "@/contracts";
import { one, run, tx } from "@/server/db";

/** Personas, demo portal logins, the demo API key and the free premium unlock exist only with SKINMAP_DEMO=true. */
export const demoMode = () => process.env.SKINMAP_DEMO === "true";

const COOKIE = "skinmap_session";
const DAY = 86_400_000;
const LIFETIME: Record<Role, number> = { user: 60 * DAY, doctor: DAY / 2, expert: DAY / 2, admin: DAY / 2 };
const sha = (s: string) => createHash("sha256").update(s).digest("hex");

const PARAMS = { N: 32768, r: 8, p: 1, maxmem: 64 * 1024 * 1024 };
const derive = (pw: string, salt: Buffer, o: ScryptOptions) =>
  new Promise<Buffer>((ok, bad) => scrypt(pw.normalize("NFKC"), salt, 32, o, (e, k) => (e ? bad(e) : ok(k))));
export async function hashPassword(pw: string): Promise<string> {
  const salt = randomBytes(16);
  return `s1$${salt.toString("base64url")}$${(await derive(pw, salt, PARAMS)).toString("base64url")}`;
}
/** Used when the account does not exist, so both answers take the same time. */
const DUMMY = `s1$${Buffer.alloc(16).toString("base64url")}$${Buffer.alloc(32).toString("base64url")}`;
export async function checkPassword(pw: string, stored: string | undefined): Promise<boolean> {
  const [v, salt, key] = (stored ?? DUMMY).split("$");
  if (v !== "s1" || !salt || !key) return false; // e.g. the demo accounts: no password opens them
  const same = timingSafeEqual(await derive(pw, Buffer.from(salt, "base64url"), PARAMS), Buffer.from(key, "base64url"));
  return same && stored !== undefined;
}

export interface UserRow { id: string; login: string; name: string; pass_hash: string; role: Role; status: "active" | "pending" | "blocked"; license: string | null; demo: number; premium_until: number; created_at: number }
export const toUser = (r: UserRow): SessionUser => ({ id: r.id, name: r.name, login: r.login, role: r.role, demo: !!r.demo, premiumUntil: r.premium_until });

export function createUser(u: { login: string; name: string; passHash: string; role: Role; status: "active" | "pending"; license?: string; id?: string; demo?: boolean }): UserRow | null {
  const id = u.id ?? `u-${randomUUID()}`;
  const n = run("INSERT OR IGNORE INTO users (id, login, name, pass_hash, role, status, license, demo, created_at) VALUES (?,?,?,?,?,?,?,?,?)",
    id, u.login, u.name, u.passHash, u.role, u.status, u.license ?? null, u.demo ? 1 : 0, Date.now());
  return n ? one<UserRow>("SELECT * FROM users WHERE id = ?", id)! : null;
}

const secure = () => (process.env.SKINMAP_PUBLIC_URL ?? "").startsWith("https://");
const cookie = (value: string, maxAge: number) => `${COOKIE}=${value}; Path=/; HttpOnly; SameSite=Lax; Max-Age=${maxAge}${secure() ? "; Secure" : ""}`;
export const clearedCookie = () => cookie("", 0);

/** Creates a session and returns the Set-Cookie value. Only a hash of the token is stored. */
export function startSession(u: Pick<UserRow, "id" | "role">): string {
  const token = randomBytes(32).toString("base64url");
  const life = LIFETIME[u.role];
  tx(() => {
    run("DELETE FROM sessions WHERE expires_at < ?", Date.now());
    run("INSERT INTO sessions VALUES (?,?,?)", sha(token), u.id, Date.now() + life);
  });
  return cookie(token, life / 1000);
}
const tokenOf = (req: Request) => req.headers.get("cookie")?.split(/;\s*/).find((c) => c.startsWith(`${COOKIE}=`))?.slice(COOKIE.length + 1);
export function endSession(req: Request) {
  const t = tokenOf(req);
  if (t) run("DELETE FROM sessions WHERE token_hash = ?", sha(t));
}

/** The demo doctor and expert are open to anyone in demo mode, so their cookie is a plain name: it works on every copy of a cloud host. */
export const startDemoSession = (role: "doctor" | "expert") => cookie(`demo.${role}`, LIFETIME[role] / 1000);

/** The signed-in, active user of this request, or null. */
export function sessionUser(req: Request): SessionUser | null {
  const t = tokenOf(req);
  if (!t) return null;
  const role = demoMode() && t.match(/^demo\.(doctor|expert)$/)?.[1];
  if (role) return toUser(demoUser(role as "doctor" | "expert"));
  const r = one<UserRow>("SELECT u.* FROM sessions s JOIN users u ON u.id = s.user_id WHERE s.token_hash = ? AND s.expires_at > ? AND u.status = 'active'", sha(t), Date.now());
  return r && (!r.demo || demoMode()) ? toUser(r) : null;
}

/** Cross-site request forgery: a browser says where a request comes from, and other sites are refused. */
export const sameOrigin = (req: Request) => req.headers.get("sec-fetch-site") === "same-origin";

export const reply = (body: unknown, status = 200, headers: Record<string, string> = {}) => Response.json(body, { status, headers: { "cache-control": "no-store", ...headers } });

/** For account routes: the user, or the response to send. Changing requests must come from our own pages. */
export function requireUser(req: Request, ...roles: Role[]): SessionUser | Response {
  if (req.method !== "GET" && !sameOrigin(req)) return reply({ error: "forbidden" }, 403);
  const u = sessionUser(req);
  if (!u) return reply({ error: "unauthorized" }, 401);
  return !roles.length || roles.includes(u.role) ? u : reply({ error: "forbidden" }, 403);
}
export const isPremium = (u: SessionUser | null) => !!u && u.premiumUntil > Date.now();

/** The demo's one-click doctor / expert: no password, demo data only. */
export function demoUser(role: "doctor" | "expert"): UserRow {
  const id = `demo-${role}`;
  return one<UserRow>("SELECT * FROM users WHERE id = ?", id)
    ?? createUser({ id, login: id, name: role === "doctor" ? "ডেমো ডাক্তার" : "ডেমো বিশেষজ্ঞ", passHash: "none", role, status: "active", demo: true })!;
}
