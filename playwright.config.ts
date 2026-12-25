import { defineConfig, devices } from "@playwright/test";
import { existsSync, mkdtempSync } from "node:fs";
import os from "node:os";
import path from "node:path";

/**
 * npm run build && npm run e2e. Runs on its own ports, with a throw-away database and a stand-in for bKash, so it never touches
 * real data or an app that is already running. The photo test needs services/vision (started here when it is installed).
 */
const PORT = 3100, BKASH = 3199, VISION = 8100;
// set once in the main process; workers inherit it
const data = (process.env.SKINMAP_E2E_DIR ??= mkdtempSync(path.join(os.tmpdir(), "skinmap-e2e-")));
const uvicorn = "services/vision/.venv/bin/uvicorn";

export default defineConfig({
  testDir: "./e2e",
  outputDir: path.join(data, "results"),
  globalSetup: "./e2e/global-setup.ts",
  fullyParallel: true,
  forbidOnly: !!process.env.CI,
  retries: process.env.CI ? 2 : 0,
  workers: process.env.CI ? 1 : 4,
  reporter: "list",
  use: { baseURL: `http://localhost:${PORT}`, trace: "on-first-retry" },
  projects: [{ name: "Mobile Chrome", use: { ...devices["Pixel 5"] } }],
  webServer: [
    { command: `node scripts/demo-bkash.mjs ${BKASH}`, port: BKASH, reuseExistingServer: false },
    ...(existsSync(uvicorn) ? [{ command: `.venv/bin/uvicorn vision_service.app:app --port ${VISION}`, cwd: "services/vision", url: `http://127.0.0.1:${VISION}/health`, reuseExistingServer: false, timeout: 60_000 }] : []),
    {
      command: `npx next start -p ${PORT}`, url: `http://localhost:${PORT}/api/account/me`, reuseExistingServer: false,
      env: {
        SKINMAP_DEMO: "true", SKINMAP_REMINDERS: "off", SKINMAP_PUBLIC_URL: `http://localhost:${PORT}`, AI_RATE_LIMIT_PER_10MIN: "500", N8N_WEBHOOK_URL: "",
        SKINMAP_DATA_DIR: data, CLINIC_DATA_DIR: path.join(data, "clinic"), SKINMAP_DATASET_DIR: path.join(data, "dataset"), VISION_SERVICE_URL: `http://127.0.0.1:${VISION}`,
        // never the real key from .env.local: these tests check the app, `npm run ai:check` checks Claude
        ANTHROPIC_API_KEY: "", ANTHROPIC_AUTH_TOKEN: "", ANTHROPIC_USE_PROFILE: "", CLINIC_API_KEY: "",
        BKASH_BASE_URL: `http://127.0.0.1:${BKASH}/v2/tokenized-checkout`, BKASH_USERNAME: "u", BKASH_PASSWORD: "p", BKASH_APP_KEY: "k", BKASH_APP_SECRET: "s",
      },
    },
  ],
});
