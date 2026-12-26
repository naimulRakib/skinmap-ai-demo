import { mkdirSync } from "node:fs";
import path from "node:path";
import { DatabaseSync } from "node:sqlite";

/**
 * The app's database: one SQLite file (default .data/skinmap.db, git-ignored). Built into Node, so there is nothing to
 * install or run. It needs a server with a persistent disk (a VPS or container volume), not a serverless host.
 * `npm run demo:reset` never touches it.
 */
export const dataDir = () => process.env.SKINMAP_DATA_DIR || path.join(process.cwd(), ".data");

/** Append only: every entry runs once, in order. Never edit one that has shipped. */
const MIGRATIONS = [
  `CREATE TABLE users (
     id TEXT PRIMARY KEY, login TEXT NOT NULL UNIQUE, name TEXT NOT NULL, pass_hash TEXT NOT NULL,
     role TEXT NOT NULL CHECK (role IN ('user','doctor','expert','admin')),
     status TEXT NOT NULL CHECK (status IN ('active','pending','blocked')),
     license TEXT, demo INTEGER NOT NULL DEFAULT 0, premium_until INTEGER NOT NULL DEFAULT 0, created_at INTEGER NOT NULL);
   CREATE TABLE sessions (token_hash TEXT PRIMARY KEY, user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE, expires_at INTEGER NOT NULL);
   CREATE INDEX sessions_user ON sessions(user_id);
   CREATE TABLE user_state (user_id TEXT PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE, rev INTEGER NOT NULL, data TEXT NOT NULL, updated_at INTEGER NOT NULL);
   CREATE TABLE push_subs (endpoint TEXT PRIMARY KEY, user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE, p256dh TEXT NOT NULL, auth TEXT NOT NULL, created_at INTEGER NOT NULL);
   CREATE INDEX push_user ON push_subs(user_id);
   CREATE TABLE push_log (user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE, day TEXT NOT NULL, task TEXT NOT NULL, PRIMARY KEY (user_id, day, task));
   CREATE TABLE payments (
     invoice TEXT PRIMARY KEY, user_id TEXT REFERENCES users(id) ON DELETE SET NULL, provider_id TEXT UNIQUE, trx_id TEXT,
     plan TEXT NOT NULL, amount TEXT NOT NULL, days INTEGER NOT NULL,
     status TEXT NOT NULL CHECK (status IN ('created','executing','paid','failed','cancelled')), created_at INTEGER NOT NULL, paid_at INTEGER);
   CREATE INDEX payments_user ON payments(user_id);
   CREATE TABLE clinic_patients (id TEXT PRIMARY KEY, owner_id TEXT NOT NULL, data TEXT NOT NULL);
   CREATE TABLE clinic_consultations (id TEXT PRIMARY KEY, patient_id TEXT NOT NULL REFERENCES clinic_patients(id) ON DELETE CASCADE, data TEXT NOT NULL);
   CREATE TABLE reviews (
     item_id TEXT NOT NULL, version TEXT NOT NULL, reviewer_id TEXT NOT NULL REFERENCES users(id), verdict TEXT NOT NULL CHECK (verdict IN ('approved','changes')),
     comment TEXT NOT NULL, created_at INTEGER NOT NULL, PRIMARY KEY (item_id, version, reviewer_id));
   CREATE TABLE settings (key TEXT PRIMARY KEY, value TEXT NOT NULL);`,
  `CREATE TABLE record_views (patient_id TEXT NOT NULL, viewer TEXT NOT NULL, at INTEGER NOT NULL);
   CREATE INDEX record_views_patient ON record_views(patient_id, at);`,
];

// route handlers and the reminder timer are separate bundles in one process: share the connection
const g = globalThis as { __skinmapDb?: { file: string; db: DatabaseSync } };

export function db(): DatabaseSync {
  const file = path.join(dataDir(), "skinmap.db");
  if (g.__skinmapDb?.file === file) return g.__skinmapDb.db;
  mkdirSync(dataDir(), { recursive: true, mode: 0o700 });
  const d = new DatabaseSync(file);
  d.exec("PRAGMA journal_mode = WAL; PRAGMA busy_timeout = 5000; PRAGMA foreign_keys = ON;");
  d.exec("BEGIN IMMEDIATE");
  try {
    const have = Number((d.prepare("PRAGMA user_version").get() as { user_version: number }).user_version);
    for (let v = have; v < MIGRATIONS.length; v++) d.exec(`${MIGRATIONS[v]}; PRAGMA user_version = ${v + 1};`);
    d.exec("COMMIT");
  } catch (e) {
    d.exec("ROLLBACK");
    throw e;
  }
  g.__skinmapDb = { file, db: d };
  return d;
}

/** Closes the file (tests, scripts). */
export function closeDb() {
  g.__skinmapDb?.db.close();
  g.__skinmapDb = undefined;
}

type Param = string | number | null;
export const one = <T>(sql: string, ...p: Param[]) => db().prepare(sql).get(...p) as T | undefined;
export const all = <T>(sql: string, ...p: Param[]) => db().prepare(sql).all(...p) as T[];
/** Returns the number of changed rows. */
export const run = (sql: string, ...p: Param[]) => Number(db().prepare(sql).run(...p).changes);

export function tx<T>(fn: () => T): T {
  db().exec("BEGIN IMMEDIATE");
  try {
    const r = fn();
    db().exec("COMMIT");
    return r;
  } catch (e) {
    db().exec("ROLLBACK");
    throw e;
  }
}
