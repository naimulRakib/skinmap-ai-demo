import { createServer, type Server } from "node:http";
import type { AddressInfo } from "node:net";
import { afterAll, beforeAll, beforeEach, expect, it, vi } from "vitest";
import { createUser } from "@/server/account/session";
import { one, run } from "@/server/db";
import { bkashReady, createPayment, handleCallback, reconcile } from "./bkash";

/** A stand-in for bKash's sandbox, answering in the shapes of the official v2 docs. */
let server: Server, base = "";
const calls: { path: string; body: Record<string, string>; headers: Record<string, unknown> }[] = [];
let mode: "ok" | "lost" | "declined" | "wrong-amount" | "down" = "ok";
let state = "Initiated", invoice = "", amount = "", seq = 0;
beforeAll(async () => {
  server = createServer((q, r) => {
    let raw = "";
    q.on("data", (c) => (raw += c)).on("end", () => {
      const path = q.url!.replace("/v2/tokenized-checkout/", ""), body = JSON.parse(raw);
      calls.push({ path, body, headers: q.headers });
      const send = (o: object, s = 200) => { r.writeHead(s, { "content-type": "application/json" }); r.end(JSON.stringify(o)); };
      const payment = () => ({ paymentId: `TR${seq}`, transactionStatus: state, amount: mode === "wrong-amount" ? "1.00" : amount, currency: "BDT", trxId: state === "Completed" ? `TRX${seq}` : undefined, merchantInvoice: invoice });
      if (path === "auth/grant-token") return send({ statusCode: "0000", id_token: "tok", expires_in: "3600", token_type: "Bearer" });
      if (path === "payment/create") { ({ merchantInvoiceNumber: invoice, amount } = body); state = "Initiated"; seq++; return send({ paymentId: `TR${seq}`, transactionStatus: "Initiated", bkashURL: `${base}/pay` }); }
      if (mode === "down") return send({}, 503);
      if (path === "payment/execute") {
        if (mode === "declined") return send({ externalCode: "2023", errorMessageEn: "Insufficient Balance" });
        state = "Completed";
        return mode === "lost" ? q.socket.destroy() : send(payment());
      }
      return send(payment());
    });
  });
  await new Promise<void>((ok) => server.listen(0, "127.0.0.1", ok));
  base = `http://127.0.0.1:${(server.address() as AddressInfo).port}/v2/tokenized-checkout`;
  expect(bkashReady()).toBe(false);
  for (const [k, v] of Object.entries({ BKASH_BASE_URL: base, BKASH_USERNAME: "u", BKASH_PASSWORD: "p", BKASH_APP_KEY: "k", BKASH_APP_SECRET: "s" })) vi.stubEnv(k, v);
});
afterAll(() => { vi.unstubAllEnvs(); server.close(); });
let uid = "";
beforeEach(() => { mode = "ok"; calls.length = 0; uid = createUser({ login: `u${Math.random()}@x.com`, name: "x", passHash: "none", role: "user", status: "active" })!.id; });
const days = () => Math.round(Math.max(0, one<{ p: number }>("SELECT premium_until p FROM users WHERE id = ?", uid)!.p - Date.now()) / 86_400_000);
const pid = () => `TR${seq}`;
const quiet = async <T,>(f: () => Promise<T>) => { const w = vi.spyOn(console, "warn").mockImplementation(() => {}), e = vi.spyOn(console, "error").mockImplementation(() => {}); try { return await f(); } finally { w.mockRestore(); e.mockRestore(); } };

it("pays once: 30 days, however often the return page is opened", async () => {
  expect(await createPayment(uid)).toBe(`${base}/pay`);
  expect(calls.find((c) => c.path === "payment/create")).toMatchObject({ body: { amount: "149.00", currency: "BDT", intent: "sale", callbackURL: "http://localhost:3000/api/payments/bkash/callback" }, headers: { authorization: "tok", "x-app-key": "k" } });
  expect(days()).toBe(0);
  expect(await Promise.all([handleCallback(pid(), "success"), handleCallback(pid(), "success")])).toContain("paid");
  expect(await handleCallback(pid(), "success")).toBe("paid");
  expect(calls.filter((c) => c.path === "payment/execute")).toHaveLength(1);
  expect(days()).toBe(30);
  await createPayment(uid);
  await handleCallback(pid(), "success");
  expect(days()).toBe(60); // extends
  expect(calls.filter((c) => c.path === "auth/grant-token").length).toBeLessThanOrEqual(1); // at most two an hour allowed
});

it("a cancelled, declined or invented payment gives nothing", async () => {
  await createPayment(uid);
  expect(await handleCallback(pid(), "cancel")).toBe("cancelled");
  expect(await handleCallback("TR-invented", "success")).toBe("failed");
  await createPayment(uid);
  mode = "declined";
  expect(await quiet(() => handleCallback(pid(), "success"))).toBe("failed");
  expect(days()).toBe(0);
});

it("an answer that got lost is found by asking again", async () => {
  await createPayment(uid);
  mode = "lost";
  expect(await quiet(() => handleCallback(pid(), "success"))).toBe("paid");
  expect(days()).toBe(30);
});

it("while bKash is down the payment waits, and the timer settles it later", async () => {
  await createPayment(uid);
  mode = "down";
  expect(await quiet(() => handleCallback(pid(), "success"))).toBe("waiting");
  mode = "ok"; state = "Completed";
  run("UPDATE payments SET created_at = ? WHERE provider_id = ?", Date.now() - 300_000, pid());
  await reconcile();
  await reconcile();
  expect(days()).toBe(30);
});

it("a completed payment over another amount is not accepted", async () => {
  await createPayment(uid);
  mode = "wrong-amount";
  expect(await quiet(() => handleCallback(pid(), "success"))).toBe("waiting");
  expect(days()).toBe(0);
});
