import { WebStandardStreamableHTTPServerTransport } from "@modelcontextprotocol/sdk/server/webStandardStreamableHttp.js";
import { json, keyViewer, validKey } from "@/server/clinic/http";
import { createMcpServer } from "@/server/mcp/server";

export const runtime = "nodejs";

/** MCP over Streamable HTTP, stateless: one server per request. Needs the clinic API key; a browser session is not enough. */
export async function POST(req: Request) {
  const key = req.headers.get("x-api-key") ?? req.headers.get("authorization")?.replace(/^Bearer /i, "");
  if (!validKey(key)) return json({ error: "unauthorized", hint: "send Authorization: Bearer <CLINIC_API_KEY>" }, 401);
  const server = createMcpServer(keyViewer());
  const transport = new WebStandardStreamableHTTPServerTransport({ sessionIdGenerator: undefined, enableJsonResponse: true });
  await server.connect(transport);
  return transport.handleRequest(req);
}

// stateless: no event stream to open and no session to close
const notAllowed = () => new Response(null, { status: 405, headers: { allow: "POST" } });
export { notAllowed as GET, notAllowed as DELETE };
