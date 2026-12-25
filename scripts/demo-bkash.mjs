/** Stand-in for bKash in the shapes of its v2 docs, for the demo and the browser tests. Asks for no number or PIN and says it is not bKash. */
import http from "node:http";
const port = Number(process.argv[2]), payments = new Map();
http.createServer((q, r) => {
  let raw = "";
  q.on("data", (c) => (raw += c)).on("end", () => {
    const url = new URL(q.url, `http://127.0.0.1:${port}`), path = url.pathname.replace("/v2/tokenized-checkout/", "");
    const send = (o) => { r.writeHead(200, { "content-type": "application/json" }); r.end(JSON.stringify(o)); };
    if (path === "/pay") {
      const id = url.searchParams.get("id"), back = (s) => `${payments.get(id).callback}?paymentID=${id}&status=${s}&signature=x`;
      r.writeHead(200, { "content-type": "text/html; charset=utf-8" });
      return r.end(`<!doctype html><html lang="bn"><meta charset="utf-8"><meta name="viewport" content="width=device-width"><title>ডেমো পেমেন্ট</title>
<style>body{font:18px/1.6 "Noto Sans Bengali",system-ui,sans-serif;background:#f8fafc;color:#0f172a;display:grid;place-items:center;min-height:100vh;margin:0}main{background:#fff;border:1px solid #e2e8f0;border-radius:24px;padding:28px;max-width:320px;text-align:center}b{display:block;font-size:34px;margin:8px 0}p{font-size:15px;color:#475569}a{display:block;padding:14px;border-radius:16px;margin-top:12px;text-decoration:none;font-weight:600}.y{background:#0d9488;color:#fff}.n{background:#f1f5f9;color:#0f172a}small{background:#fef3c7;color:#78350f;padding:4px 12px;border-radius:99px}</style>
<main><small>সাজানো পাতা, আসল bKash নয়</small><b>${Number(payments.get(id).amount).toLocaleString("bn-BD")} টাকা</b><p>আসল অ্যাপে এখানে bKash-এর নিজের পাতা খুলবে। এখানে কোনো টাকা কাটে না, নম্বর বা পিন লাগে না।</p><a class="y" href="${back("success")}">পেমেন্ট সফল ধরে নিন</a><a class="n" href="${back("cancel")}">বাতিল করুন</a></main>`);
    }
    const b = raw ? JSON.parse(raw) : {};
    if (path === "auth/grant-token") return send({ statusCode: "0000", id_token: "tok", expires_in: "3600", token_type: "Bearer" });
    if (path === "payment/create") {
      const id = `TR${payments.size + 1}`;
      payments.set(id, { callback: b.callbackURL, state: "Initiated", amount: b.amount, invoice: b.merchantInvoiceNumber });
      return send({ paymentId: id, transactionStatus: "Initiated", bkashURL: `http://127.0.0.1:${port}/pay?id=${id}` });
    }
    const p = payments.get(b.paymentId);
    if (!p) return send({ externalCode: "404", errorMessageEn: "not found" });
    if (path === "payment/execute") p.state = "Completed";
    send({ paymentId: b.paymentId, transactionStatus: p.state, amount: p.amount, currency: "BDT", merchantInvoice: p.invoice, trxId: p.state === "Completed" ? `X${b.paymentId}` : undefined });
  });
}).listen(port, "127.0.0.1");
