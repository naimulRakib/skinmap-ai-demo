import { existsSync } from "node:fs";
import path from "node:path";
import { defineConfig } from "vitest/config";

// npm run ai:check: asks the real Gemini 20 questions, never part of `npm test`. The doctor's brief is only made in demo mode.
for (const f of [".env.local", ".env"]) if (existsSync(f)) process.loadEnvFile(f);
process.env.SKINMAP_DEMO = "true";
if (!process.env.GEMINI_API_KEY && !process.env.GOOGLE_API_KEY) {
  console.error("ai:check needs a Gemini key: put GEMINI_API_KEY=... in .env.local (https://aistudio.google.com/apikey)");
  process.exit(1);
}

export default defineConfig({
  test: { environment: "node", globals: true, include: ["evals/**/*.eval.ts"], testTimeout: 120_000, maxConcurrency: 4, retry: 0 },
  resolve: { alias: { "@": path.resolve(__dirname, "./src") } },
});
