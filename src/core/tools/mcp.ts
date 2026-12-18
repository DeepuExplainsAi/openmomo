/**
 * MCP (Model Context Protocol) client/manager (spec §2, §4.1).
 * External and built-in MCP servers run over `stdio` or local HTTP.
 * Bundled integration: Chrome DevTools MCP (`npx chrome-devtools-mcp@latest`)
 * with `--isolated` default (temp user-data-dir auto-deleted on close) and
 * `--autoConnect` / `--browserUrl` attach modes.
 */
import { spawn, type ChildProcessWithoutNullStreams } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import crypto from "node:crypto";
import { getAppDataDir } from "@/core/storage/db";
import type { McpServerStatus } from "@/lib/types";

interface McpServer {
  id: string;
  name: string;
  transport: "stdio" | "http";
  command: string;
  args: string[];
  child?: ChildProcessWithoutNullStreams;
  httpUrl?: string;
  isolated?: boolean;
  tempProfileDir?: string;
  nextId: number;
  pending: Map<number, { resolve: (v: unknown) => void; reject: (e: Error) => void }>;
  buffer: string;
  initialized: boolean;
  tools: { name: string; description?: string }[];
  lastError?: string;
}

const servers = new Map<string, McpServer>();

function tmpProfileRoot(): string {
  const dir = path.join(getAppDataDir(), "tmp");
  fs.mkdirSync(dir, { recursive: true });
  return dir;
}

export const BUILTIN_SERVERS: { id: string; name: string; command: string; args: string[]; isolated?: boolean }[] = [
  {
    id: "chrome-devtools",
    name: "Chrome DevTools MCP (built-in)",
    command: "npx",
    args: ["chrome-devtools-mcp@latest", "--isolated"],
    isolated: true,
  },
];

export function listMcpServers(): McpServerStatus[] {
  const all: { id: string; name: string; command: string; args: string[]; transport: "stdio" | "http"; isolated?: boolean; running: boolean }[] = [
    ...BUILTIN_SERVERS.map((b) => ({ ...b, transport: "stdio" as const, running: servers.has(b.id) })),
  ];
  for (const [id, srv] of servers) {
    if (!all.find((a) => a.id === id)) {
      all.push({ id, name: srv.name, command: srv.command, args: srv.args, transport: srv.transport, running: true });
    }
  }
  return all.map((s) => {
    const live = servers.get(s.id);
    return {
      id: s.id,
      name: s.name,
      transport: s.transport,
      command: `${s.command} ${s.args.join(" ")}`.trim(),
      running: Boolean(live?.child && live.child.exitCode === null),
      toolCount: live?.tools.length || 0,
      isolated: Boolean(live?.isolated ?? (s as { isolated?: boolean }).isolated),
      lastError: live?.lastError,
    };
  });
}

function rpc(srv: McpServer, method: string, params: Record<string, unknown>): Promise<unknown> {
  return new Promise((resolve, reject) => {
    if (!srv.child || srv.child.exitCode !== null) {
      reject(new Error(`MCP server ${srv.id} is not running.`));
      return;
    }
    const id = ++srv.nextId;
    srv.pending.set(id, { resolve, reject });
    srv.child.stdin.write(`${JSON.stringify({ jsonrpc: "2.0", id, method, params })}\n`);
    setTimeout(() => {
      if (srv.pending.has(id)) {
        srv.pending.delete(id);
        reject(new Error(`MCP ${method} timed out.`));
      }
    }, 60_000);
  });
}

function handleLine(srv: McpServer, line: string): void {
  let msg: { id?: number; result?: unknown; error?: { message?: string } };
  try {
    msg = JSON.parse(line);
  } catch {
    return;
  }
  if (typeof msg.id === "number" && srv.pending.has(msg.id)) {
    const waiter = srv.pending.get(msg.id)!;
    srv.pending.delete(msg.id);
    if (msg.error) waiter.reject(new Error(msg.error.message || "MCP error"));
    else waiter.resolve(msg.result);
  }
}

export async function startMcpServer(id: string, opts?: { browserUrl?: string }): Promise<McpServerStatus> {
  if (servers.has(id)) return listMcpServers().find((s) => s.id === id)!;
  const def = BUILTIN_SERVERS.find((b) => b.id === id) || { id, name: id, command: "npx", args: [id], isolated: false };

  const tempProfileDir = def.isolated
    ? path.join(tmpProfileRoot(), `mcp-${id}-${crypto.randomBytes(4).toString("hex")}`)
    : undefined;
  if (tempProfileDir) fs.mkdirSync(tempProfileDir, { recursive: true });

  const args = [...def.args];
  if (tempProfileDir) {
    const i = args.indexOf("--isolated");
    if (i >= 0) args.splice(i, 1);
    args.push("--isolated", `--user-data-dir=${tempProfileDir}`);
  }
  if (opts?.browserUrl) args.push("--autoConnect", `--browserUrl=${opts.browserUrl}`);

  const child = spawn(def.command, args, {
    stdio: ["pipe", "pipe", "pipe"],
    env: { ...process.env },
  }) as ChildProcessWithoutNullStreams;

  const srv: McpServer = {
    id,
    name: def.name,
    transport: "stdio",
    command: def.command,
    args,
    child,
    isolated: Boolean(def.isolated),
    tempProfileDir,
    nextId: 0,
    pending: new Map(),
    buffer: "",
    initialized: false,
    tools: [],
  };
  servers.set(id, srv);

  child.stdout.on("data", (chunk) => {
    srv.buffer += String(chunk);
    let idx: number;
    while ((idx = srv.buffer.indexOf("\n")) >= 0) {
      const line = srv.buffer.slice(0, idx).trim();
      srv.buffer = srv.buffer.slice(idx + 1);
      if (line) handleLine(srv, line);
    }
  });
  child.stderr.on("data", (chunk) => {
    srv.lastError = String(chunk).slice(0, 300);
  });
  child.on("exit", () => {
    cleanupTempProfile(srv);
    servers.delete(id);
  });

  // MCP initialize + tools/list handshake.
  try {
    await rpc(srv, "initialize", {
      protocolVersion: "2024-11-05",
      capabilities: {},
      clientInfo: { name: "openmomo", version: "1.0.0" },
    });
    srv.initialized = true;
    const toolsRes = (await rpc(srv, "tools/list", {})) as { tools?: { name: string; description?: string }[] };
    srv.tools = toolsRes.tools || [];
  } catch (err) {
    srv.lastError = err instanceof Error ? err.message.slice(0, 300) : String(err);
  }

  return listMcpServers().find((s) => s.id === id)!;
}

export async function stopMcpServer(id: string): Promise<boolean> {
  const srv = servers.get(id);
  if (!srv) return false;
  srv.child?.kill("SIGTERM");
  cleanupTempProfile(srv);
  servers.delete(id);
  return true;
}

/** Spec §5.2 rule 1 — ephemeral `--isolated` profiles auto-delete on close. */
function cleanupTempProfile(srv: McpServer): void {
  if (srv.tempProfileDir && fs.existsSync(srv.tempProfileDir)) {
    try {
      fs.rmSync(srv.tempProfileDir, { recursive: true, force: true });
    } catch {
      /* janitor sweeps leftovers */
    }
    srv.tempProfileDir = undefined;
  }
}

export async function listMcpTools(serverId: string): Promise<{ name: string; description?: string }[]> {
  const srv = servers.get(serverId);
  if (!srv) return [];
  if (!srv.initialized) return srv.tools;
  const res = (await rpc(srv, "tools/list", {})) as { tools?: { name: string; description?: string }[] };
  srv.tools = res.tools || [];
  return srv.tools;
}

export async function callMcpTool(serverId: string, tool: string, args: Record<string, unknown>): Promise<unknown> {
  const srv = servers.get(serverId);
  if (!srv) throw new Error(`MCP server ${serverId} is not running. Start it first (Settings → Built-in Tools).`);
  return rpc(srv, "tools/call", { name: tool, arguments: args });
}

/** Graceful shutdown of every MCP child process + temp profile (spec §5.4). */
export async function shutdownAllMcp(): Promise<void> {
  for (const [id] of servers) {
    await stopMcpServer(id);
  }
}
