export const dynamic = 'force-dynamic';
export const revalidate = 0;
/**
 * /api/mcp — MCP server manager (spec §2, §4.1).
 *   GET  → server statuses + tools of running servers
 *   POST { action: "start",  serverId, browserUrl? }  (chrome-devtools supports
 *         --isolated default + --autoConnect/--browserUrl attach)
 *   POST { action: "stop",   serverId }
 *   POST { action: "tools",  serverId }
 *   POST { action: "call",   serverId, tool, arguments }
 */
import { NextResponse } from "next/server";
import { listMcpServers, startMcpServer, stopMcpServer, listMcpTools, callMcpTool, shutdownAllMcp } from "@/core/tools/mcp";
import { updateState } from "@/lib/store";
import { sanitizeErrorMessage } from "@/lib/security";

export async function GET() {
  return NextResponse.json({ servers: listMcpServers() });
}

export async function POST(req: Request) {
  try {
    const body = (await req.json()) as {
      action: "start" | "stop" | "tools" | "call" | "shutdown_all";
      serverId?: string;
      browserUrl?: string;
      tool?: string;
      arguments?: Record<string, unknown>;
    };

    if (body.action === "start") {
      const status = await startMcpServer(String(body.serverId || ""), { browserUrl: body.browserUrl });
      updateState((s) => {
        s.activityLog.unshift({
          id: `act-${Date.now()}`,
          title: `MCP started · ${status.name}`,
          summary: `${status.toolCount} tools available`,
          timeLabel: "Just now",
          status: "completed",
        });
      });
      return NextResponse.json({ ok: true, server: status });
    }
    if (body.action === "stop") {
      const ok = await stopMcpServer(String(body.serverId || ""));
      return NextResponse.json({ ok });
    }
    if (body.action === "tools") {
      return NextResponse.json({ tools: await listMcpTools(String(body.serverId || "")) });
    }
    if (body.action === "call") {
      const result = await callMcpTool(String(body.serverId || ""), String(body.tool || ""), body.arguments || {});
      return NextResponse.json({ result });
    }
    if (body.action === "shutdown_all") {
      await shutdownAllMcp();
      return NextResponse.json({ ok: true });
    }
    return NextResponse.json({ error: "Unknown action." }, { status: 400 });
  } catch (err) {
    return NextResponse.json({ error: sanitizeErrorMessage(err) }, { status: 500 });
  }
}
