import { createRateLimiter } from "@/server/ai/ratelimit";
import { reply, requireUser } from "@/server/account/session";
import { all, run } from "@/server/db";
import { sendPush, type Sub } from "@/server/push/send";

export const runtime = "nodejs";
const DELAY_MS = 8000;
const limiter = createRateLimiter({ limit: 5, windowMs: 10 * 60_000 });

/** Sends this person a test reminder a few seconds later, so they can close the app first and see that it still arrives. */
export async function POST(req: Request) {
  const u = requireUser(req, "user");
  if (u instanceof Response) return u;
  const subs = all<Sub>("SELECT endpoint, p256dh, auth FROM push_subs WHERE user_id = ?", u.id);
  if (!subs.length) return reply({ error: "no_device" }, 409);
  if (!limiter.take(u.id)) return reply({ error: "rate_limited" }, 429);
  setTimeout(async () => {
    for (const s of subs) if (await sendPush(s, { title: "টেস্ট রিমাইন্ডার", body: "অ্যাপ বন্ধ থাকলেও সময়মতো এভাবেই মনে করিয়ে দেব।", tag: "skinmap-test" }) === "gone") run("DELETE FROM push_subs WHERE endpoint = ?", s.endpoint);
  }, DELAY_MS).unref();
  return reply({ devices: subs.length }, 202);
}
