import { existsSync } from "node:fs";
import path from "node:path";
import { defineConfig } from "vitest/config";

// npm run ai:check: asks the real Claude 20 questions (costs money), never part of `npm test`
for (const f of [".env.local", ".env"]) if (existsSync(f)) process.loadEnvFile(f);
if (!process.env.ANTHROPIC_API_KEY && !process.env.ANTHROPIC_AUTH_TOKEN && process.env.ANTHROPIC_USE_PROFILE !== "true") {
  console.error("ai:check needs Claude access. Either run `ant auth login` and set ANTHROPIC_USE_PROFILE=true, or put ANTHROPIC_API_KEY=... in .env.local");
  process.exit(1);
}

export default defineConfig({
  test: { environment: "node", globals: true, include: ["evals/**/*.eval.ts"], testTimeout: 120_000, maxConcurrency: 4, retry: 0 },
  resolve: { alias: { "@": path.resolve(__dirname, "./src") } },
});
