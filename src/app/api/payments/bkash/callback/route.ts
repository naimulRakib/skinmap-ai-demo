import { publicUrl } from "@/server/automation/digest";
import { handleCallback } from "@/server/payments/bkash";

export const runtime = "nodejs";

/** bKash sends the customer's browser here. The query string proves nothing: handleCallback asks bKash. */
export async function GET(req: Request) {
  const q = new URL(req.url).searchParams;
  const id = q.get("paymentID") ?? q.get("paymentId") ?? "";
  const outcome = id && id.length <= 100 ? await handleCallback(id, q.get("status") ?? "") : "failed";
  return Response.redirect(`${publicUrl()}/bn/premium?payment=${outcome}`, 303);
}
