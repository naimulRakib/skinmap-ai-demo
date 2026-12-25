/** Stand-in for bKash's sandbox in the shapes of its v2 docs. Its "payment page" has a pay and a cancel link. */
import http from "node:http";
const port = Number(process.argv[2]), payments = new Map();
http.createServer((q, r) => {
  let raw = "";
  q.on("data", (c) => (raw += c)).on("end", () => {
    const url = new URL(q.url, `http://127.0.0.1:${port}`), path = url.pathname.replace("/v2/tokenized-checkout/", "");
    const send = (o) => { r.writeHead(200, { "content-type": "application/json" }); r.end(JSON.stringify(o)); };
    if (path === "/pay") {
      const id = url.searchParams.get("id"), back = (s) => `${payments.get(id).callback}?paymentID=${id}&status=${s}&signature=x`;
      r.writeHead(200, { "content-type": "text/html" });
      return r.end(`<h1>bKash</h1><a href="${back("success")}">pay</a> <a href="${back("cancel")}">cancel</a>`);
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
