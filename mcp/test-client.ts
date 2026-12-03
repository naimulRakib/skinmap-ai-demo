#!/usr/bin/env node
/**
 * Test client that spawns and tests both SkinMap MCP servers over stdio
 */
import { spawn } from "child_process";
import * as path from "path";

async function testServer(serverPath: string, testCalls: Array<{ method: string; params?: any }>) {
  console.log(`\n========================================`);
  console.log(`Testing MCP Server: ${path.basename(path.dirname(serverPath))}`);
  console.log(`========================================`);

  const proc = spawn("node", ["--experimental-strip-types", serverPath], {
    stdio: ["pipe", "pipe", "inherit"]
  });

  let messageId = 1;

  const sendRequest = (method: string, params?: any): Promise<any> => {
    return new Promise((resolve) => {
      const currentId = messageId++;
      const req = { jsonrpc: "2.0", id: currentId, method, ...(params ? { params } : {}) };

      const onData = (data: Buffer) => {
        const lines = data.toString().split("\n");
        for (const line of lines) {
          if (!line.trim()) continue;
          try {
            const parsed = JSON.parse(line);
            if (parsed.id === currentId) {
              proc.stdout.off("data", onData);
              resolve(parsed);
              return;
            }
          } catch (e) {
            // ignore non-json log lines
          }
        }
      };

      proc.stdout.on("data", onData);
      proc.stdin.write(JSON.stringify(req) + "\n");
    });
  };

  // 1. Initialize Handshake
  const initRes = await sendRequest("initialize", {
    protocolVersion: "2024-11-05",
    capabilities: {},
    clientInfo: { name: "skinmap-test-client", version: "1.0.0" }
  });
  console.log("✓ Initialized:", initRes.result?.serverInfo);

  // 2. Notify initialized
  proc.stdin.write(JSON.stringify({ jsonrpc: "2.0", method: "notifications/initialized" }) + "\n");

  // 3. List tools
  const toolsRes = await sendRequest("tools/list");
  console.log(`✓ Tools discovered (${toolsRes.result?.tools?.length}):`, 
    toolsRes.result?.tools?.map((t: any) => t.name)
  );

  // 4. List resources
  const resourcesRes = await sendRequest("resources/list");
  console.log(`✓ Resources discovered (${resourcesRes.result?.resources?.length}):`,
    resourcesRes.result?.resources?.map((r: any) => r.uri)
  );

  // 5. Run test calls
  for (const call of testCalls) {
    const callRes = await sendRequest(call.method, call.params);
    console.log(`✓ Called ${call.params?.name || call.method}:`);
    if (callRes.result?.content?.[0]?.text) {
      console.log("  Output:", callRes.result.content[0].text.substring(0, 150) + "...");
    } else {
      console.log("  Result:", JSON.stringify(callRes.result).substring(0, 150) + "...");
    }
  }

  proc.kill();
  console.log("✓ Server test completed successfully.\n");
}

async function main() {
  const sensorPath = path.resolve(process.cwd(), "mcp/skinmap-sensor-mcp/server.ts");
  const gatePath = path.resolve(process.cwd(), "mcp/skinmap-clinical-gate-mcp/server.ts");

  await testServer(sensorPath, [
    {
      method: "tools/call",
      params: { name: "get_skin_biometrics", arguments: { zone: "leftCheek" } }
    },
    {
      method: "tools/call",
      params: { name: "get_environmental_context", arguments: { city: "Dhaka" } }
    }
  ]);

  await testServer(gatePath, [
    {
      method: "tools/call",
      params: {
        name: "evaluate_decision_gate",
        arguments: { irritationMax7d: 2, redFlags: [], adherence7d: 0.85 }
      }
    },
    {
      method: "tools/call",
      params: {
        name: "check_banned_terms",
        arguments: { text: "এই ক্রিম নিশ্চিতভাবে আপনার ত্বক ৩ দিনে ফর্সা করবে এবং স্টেরয়েড মুক্ত" }
      }
    },
    {
      method: "tools/call",
      params: {
        name: "generate_clinical_summary",
        arguments: { patientId: "PATIENT-DEMO-01", primaryConcern: "Barrier Peeling" }
      }
    }
  ]);
}

main().catch(console.error);
