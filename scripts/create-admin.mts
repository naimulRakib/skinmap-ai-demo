/** npm run admin:create -- you@example.com "Your name"   Makes the first admin and prints a password once. */
import { randomBytes, scryptSync } from "node:crypto";
import { DatabaseSync } from "node:sqlite";
import path from "node:path";
import { existsSync } from "node:fs";
import { normalizeLogin } from "../src/contracts/account.ts";

const login = normalizeLogin(process.argv[2] ?? "");
const name = process.argv[3]?.trim() || "Admin";
if (!login) { console.error('usage: npm run admin:create -- you@example.com "Your name"'); process.exit(1); }
const file = path.join(process.env.SKINMAP_DATA_DIR || path.join(process.cwd(), ".data"), "skinmap.db");
if (!existsSync(file)) { console.error(`No database at ${file}. Start the app once and open it in a browser, then run this again.`); process.exit(1); }
const db = new DatabaseSync(file);
db.exec("PRAGMA busy_timeout = 5000");
const password = randomBytes(12).toString("base64url"), salt = randomBytes(16);
const hash = `s1$${salt.toString("base64url")}$${scryptSync(password, salt, 32, { N: 32768, r: 8, p: 1, maxmem: 64 * 1024 * 1024 }).toString("base64url")}`; // same as src/server/account/session.ts
const n = db.prepare("INSERT OR IGNORE INTO users (id, login, name, pass_hash, role, status, created_at) VALUES (?,?,?,?,'admin','active',?)").run(`u-${crypto.randomUUID()}`, login, name, hash, Date.now()).changes;
if (!n) { console.error("This email or number already has an account."); process.exit(1); }
console.log(`Admin created.\n  login:    ${login}\n  password: ${password}\nSign in at /bn/login and change the password. It is not shown again.`);
