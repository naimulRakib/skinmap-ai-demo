import Anthropic from "@anthropic-ai/sdk";
import { createRateLimiter } from "./ratelimit";
import { createAiService, type AiService } from "./service";

let service: AiService | null = null;
let limiter: ReturnType<typeof createRateLimiter> | null = null;

/** Credentials: ANTHROPIC_API_KEY / ANTHROPIC_AUTH_TOKEN, or opt in to an `ant auth login` profile. */
function hasCredentials() {
  return !!(process.env.ANTHROPIC_API_KEY || process.env.ANTHROPIC_AUTH_TOKEN || process.env.ANTHROPIC_USE_PROFILE === "true");
}

export function getAiService(): AiService {
  service ??= createAiService({
    client: hasCredentials() ? new Anthropic() : null,
    chatModel: process.env.CLAUDE_CHAT_MODEL || "claude-sonnet-5-5",
    explainModel: process.env.CLAUDE_EXPLAIN_MODEL || "claude-haiku-5-5",
  });
  return service;
}

export function getLimiter() {
  limiter ??= createRateLimiter({
    limit: Number(process.env.AI_RATE_LIMIT_PER_10MIN) || 20,
    windowMs: 10 * 60 * 1000,
  });
  return limiter;
}
