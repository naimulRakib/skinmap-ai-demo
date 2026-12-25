import { mkdtempSync, rmSync } from "node:fs";
import os from "node:os";
import path from "node:path";
import { afterAll } from "vitest";

// every test file gets its own empty database, never the real .data folder
const dir = mkdtempSync(path.join(os.tmpdir(), "skinmap-db-"));
process.env.SKINMAP_DATA_DIR = dir;
process.env.SKINMAP_DEMO = "true";
for (const k of ["BKASH_USERNAME", "BKASH_PASSWORD", "BKASH_APP_KEY", "BKASH_APP_SECRET", "SKINMAP_PUBLIC_URL", "CLINIC_API_KEY"]) delete process.env[k];
afterAll(async () => {
  const { closeDb } = await import("@/server/db");
  closeDb();
  rmSync(dir, { recursive: true, force: true });
});
