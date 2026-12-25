import { labeling } from "@/server/labeling/store";

export const runtime = "nodejs";

/** Consent withdrawal by the contributor. */
export async function DELETE(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const ok = await labeling.withdraw((await params).id, req.headers.get("x-withdraw-token") ?? "");
  return ok ? new Response(null, { status: 204 }) : Response.json({ error: "not_found" }, { status: 404 });
}
