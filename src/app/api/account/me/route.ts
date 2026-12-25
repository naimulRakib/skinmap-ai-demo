import type { MeResponse } from "@/contracts";
import { demoMode, reply, sessionUser } from "@/server/account/session";
import { one } from "@/server/db";
import { bkashReady, bkashSimulated } from "@/server/payments/bkash";
import { vapidPublicKey } from "@/server/push/send";

export const runtime = "nodejs";

export async function GET(req: Request) {
  const user = sessionUser(req);
  const rev = user ? (one<{ rev: number }>("SELECT rev FROM user_state WHERE user_id = ?", user.id)?.rev ?? 0) : 0;
  return reply({ user, demo: demoMode(), rev, payments: bkashReady(), paymentsSimulated: bkashSimulated(), vapidKey: vapidPublicKey() } satisfies MeResponse);
}
