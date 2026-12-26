import { randomUUID } from "node:crypto";
import { z } from "zod";
import { publicUrl } from "@/server/automation/digest";
import { all, one, run, tx } from "@/server/db";

/**
 * bKash Tokenized Checkout v2, without agreement: create -> the customer pays on bKash's page -> callback -> execute.
 * Docs: https://developer.bka.sh/docs/create-payment-3 (read 2026-12-25). The callback is only a hint: money counts only
 * when execute or query says "Completed" for our own invoice and amount.
 */
const SANDBOX = "https://tokenized.sandbox.bka.sh/v2/tokenized-checkout";
const cfg = () => ({
  base: (process.env.BKASH_BASE_URL || SANDBOX).replace(/\/$/, ""),
  username: process.env.BKASH_USERNAME, password: process.env.BKASH_PASSWORD, appKey: process.env.BKASH_APP_KEY, appSecret: process.env.BKASH_APP_SECRET,
});
export const bkashReady = () => { const c = cfg(); return !!(c.username && c.password && c.appKey && c.appSecret); };

/** `npm run demo` pays at a stand-in on this computer (scripts/demo-bkash.mjs). */
export const bkashSimulated = () => ["127.0.0.1", "localhost"].includes(new URL(cfg().base).hostname);

export const PREMIUM_DAYS = 30;
/** Price in taka with two decimals. */
export function premiumPrice(): string {
  const n = Number(process.env.SKINMAP_PREMIUM_BDT || 149);
  if (!Number.isFinite(n) || n < 1 || n > 10_000) throw new Error("SKINMAP_PREMIUM_BDT must be an amount in taka");
  return n.toFixed(2);
}

const Token = z.object({ id_token: z.string().min(1), expires_in: z.coerce.number().default(3600) });
const Created = z.object({ paymentId: z.string().min(1).max(100), bkashURL: z.string().optional(), bKashURL: z.string().optional() });
const State = z.object({
  paymentId: z.string(), transactionStatus: z.string(), amount: z.coerce.number(), currency: z.string(), trxId: z.string().nullish(),
  merchantInvoiceNumber: z.string().optional(), merchantInvoice: z.string().optional(),
});
type State = z.infer<typeof State>;

async function post(path: string, headers: Record<string, string>, body: unknown): Promise<unknown> {
  const r = await fetch(`${cfg().base}/${path}`, {
    method: "POST", headers: { "content-type": "application/json", accept: "application/json", ...headers }, body: JSON.stringify(body), signal: AbortSignal.timeout(30_000),
  });
  const j = (await r.json().catch(() => null)) as Record<string, unknown> | null;
  if (!r.ok || !j || j.externalCode) throw new Error(`bKash ${path}: ${r.status} ${String(j?.externalCode ?? j?.statusCode ?? "")}`);
  return j;
}

let pending: Promise<string> | null = null;
/** bKash blocks the app for an hour after more than two grants an hour, so the token is kept in the database. */
async function token(): Promise<string> {
  const { username, password, appKey, appSecret, base } = cfg();
  const id = `${base}|${appKey}`;
  const saved = one<{ value: string }>("SELECT value FROM settings WHERE key = 'bkash_token'");
  const t = saved ? (JSON.parse(saved.value) as { id: string; token: string; until: number }) : null;
  if (t?.id === id && t.until > Date.now()) return t.token;
  pending ??= (async () => {
    const g = Token.parse(await post("auth/grant-token", { username: username!, password: password! }, { app_key: appKey, app_secret: appSecret }));
    run("INSERT INTO settings VALUES ('bkash_token', ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value", JSON.stringify({ id, token: g.id_token, until: Date.now() + (g.expires_in - 300) * 1000 }));
    return g.id_token;
  })().finally(() => { pending = null; });
  return pending;
}
const call = async (path: string, body: unknown) => post(path, { authorization: await token(), "x-app-key": cfg().appKey! }, body);

/** Starts a payment and returns bKash's page to send the customer to. */
export async function createPayment(userId: string): Promise<string> {
  const invoice = `SM${randomUUID().replaceAll("-", "").slice(0, 20)}`;
  const amount = premiumPrice();
  run("INSERT INTO payments (invoice, user_id, plan, amount, days, status, created_at) VALUES (?,?,?,?,?,'created',?)", invoice, userId, "premium", amount, PREMIUM_DAYS, Date.now());
  try {
    const r = Created.parse(await call("payment/create", {
      payerReference: invoice, callbackURL: `${publicUrl()}/api/payments/bkash/callback`, amount, currency: "BDT", intent: "sale", merchantInvoiceNumber: invoice,
    }));
    const url = new URL(r.bkashURL ?? r.bKashURL ?? "");
    const trusted = (url.protocol === "https:" && (url.hostname === "bka.sh" || url.hostname.endsWith(".bka.sh") || url.hostname.endsWith(".bkash.com"))) || url.origin === new URL(cfg().base).origin;
    if (!trusted) throw new Error("bKash returned an unexpected address");
    run("UPDATE payments SET provider_id = ? WHERE invoice = ?", r.paymentId, invoice);
    return url.toString();
  } catch (e) {
    run("UPDATE payments SET status = 'failed' WHERE invoice = ?", invoice);
    throw e;
  }
}

interface Payment { invoice: string; user_id: string | null; provider_id: string; amount: string; days: number; status: string }
export type Outcome = "paid" | "failed" | "cancelled" | "waiting";

/** Records bKash's answer. Premium is added exactly once, however often this runs. */
function settle(p: Payment, s: State): Outcome {
  if (s.transactionStatus !== "Completed") {
    run("UPDATE payments SET status = 'failed' WHERE invoice = ? AND status = 'executing'", p.invoice);
    return "failed";
  }
  if (s.paymentId !== p.provider_id || s.amount !== Number(p.amount) || s.currency !== "BDT" || (s.merchantInvoiceNumber ?? s.merchantInvoice ?? p.invoice) !== p.invoice) {
    console.error(`[bkash] ${p.invoice}: completed payment does not match the order, check it by hand`);
    return "waiting";
  }
  tx(() => {
    if (run("UPDATE payments SET status = 'paid', trx_id = ?, paid_at = ? WHERE invoice = ? AND status = 'executing'", s.trxId ?? null, Date.now(), p.invoice) === 1 && p.user_id) {
      run("UPDATE users SET premium_until = MAX(premium_until, ?) + ? WHERE id = ?", Date.now(), p.days * 86_400_000, p.user_id);
    }
  });
  return "paid";
}
const query = async (p: Payment) => settle(p, State.parse(await call("query/payment", { paymentId: p.provider_id })));

/** The customer came back from bKash. */
export async function handleCallback(paymentId: string, status: string): Promise<Outcome> {
  const p = one<Payment>("SELECT * FROM payments WHERE provider_id = ?", paymentId);
  if (!p) return "failed";
  if (p.status === "paid") return "paid";
  if (status !== "success") {
    run("UPDATE payments SET status = ? WHERE invoice = ? AND status = 'created'", status === "cancel" ? "cancelled" : "failed", p.invoice);
    return status === "cancel" ? "cancelled" : "failed";
  }
  // a payment can be executed once: whoever flips the row runs it, a double click only asks for the state
  const mine = run("UPDATE payments SET status = 'executing' WHERE invoice = ? AND status IN ('created','cancelled','failed')", p.invoice) === 1;
  try {
    if (mine) {
      try {
        return settle(p, State.parse(await call("payment/execute", { paymentId })));
      } catch (e) {
        console.warn("[bkash] execute gave no clear answer, asking for the state:", e instanceof Error ? e.message : "error");
      }
    }
    return await query(p);
  } catch {
    return "waiting"; // reconcile() settles it later
  }
}

/** Payments whose result never reached us (timeout, restart). Called by the server's timer. */
export async function reconcile(): Promise<void> {
  if (!bkashReady()) return;
  for (const p of all<Payment>("SELECT * FROM payments WHERE status = 'executing' AND created_at BETWEEN ? AND ? LIMIT 5", Date.now() - 2 * 86_400_000, Date.now() - 120_000)) {
    try { await query(p); } catch { /* next round */ }
  }
}
