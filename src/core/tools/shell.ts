/**
 * Permission-Gated Local Shell & File Engine (spec §4.3).
 *
 * Desktop: local workspace shell rooted at `<app-data>/workspace/` with the
 * `Agents/<id>/` + `Shared/` layout, replacing the old `run_orgo_bash`
 * Orgo-cloud tool. Destructive commands are gated behind inline Approval
 * Cards (see core/tools/approvals.ts).
 *
 * Android: only reachable when the master toggle "Enable Local File & Shell
 * Access" is ON (OFF by default) — enforced at the API layer.
 */
import fs from "node:fs";
import path from "node:path";
import { spawn, type ChildProcessByStdio } from "node:child_process";
import type { Readable } from "node:stream";
import { getWorkspaceDir } from "@/core/storage/state-store";
import { getAppDataDir } from "@/core/storage/db";

export interface ShellResult {
  output: string;
  exitCode: number;
  durationMs: number;
  cwd: string;
}

const MAX_OUTPUT = 64 * 1024;
const TIMEOUT_MS = 30_000;

/** Workspace layout: Agents/<id>/ + Shared/ (spec §4.3). */
export function ensureWorkspaceLayout(): { root: string; agentsDir: string; sharedDir: string } {
  const root = getWorkspaceDir();
  const agentsDir = path.join(root, "Agents");
  const sharedDir = path.join(root, "Shared");
  fs.mkdirSync(agentsDir, { recursive: true });
  fs.mkdirSync(sharedDir, { recursive: true });
  return { root, agentsDir, sharedDir };
}

/**
 * Destructive-command detection (drives the Approval Card gate).
 * Deliberately broad: anything that deletes, overwrites, moves, formats,
 * kills processes, changes permissions, or reaches outside the workspace.
 */
export function isDestructiveCommand(command: string): boolean {
  const patterns = [
    /\brm\b/, /\brmdir\b/, /\bunlink\b/, /\bshred\b/, /\bdd\b/, /\bmkfs/,
    /\bmv\b/, /\btruncate\b/, /\bchmod\b/, /\bchown\b/, /\bchgrp\b/,
    /\bkill\b/, /\bpkill\b/, /\bshutdown\b/, /\breboot\b/, /\bhalt\b/,
    /\bformat\b/, /\bdiskpart\b/, /\bgit\s+(reset|clean|push|filter-branch)\b/,
    /\b(curl|wget)\b.*\|\s*(sh|bash|zsh)\b/, /\bsudo\b/, /\bsu\b/,
    />\s*\/(etc|usr|bin|sbin|boot|sys|proc|dev)\b/, /\bdrop\s+table\b/i,
    /\bDROP\s+DATABASE\b/i, /\bexec\b/, /\beval\b/,
  ];
  return patterns.some((p) => p.test(command));
}

function resolveScoped(relOrAbs: string): string {
  const { root, agentsDir, sharedDir } = ensureWorkspaceLayout();
  void agentsDir;
  void sharedDir;
  const resolved = path.isAbsolute(relOrAbs) ? relOrAbs : path.resolve(root, relOrAbs);
  const appRoot = getAppDataDir();
  if (!resolved.startsWith(path.resolve(root)) && !resolved.startsWith(path.resolve(appRoot))) {
    throw new Error(`Path escapes the local workspace: ${relOrAbs}`);
  }
  return resolved;
}

export function readWorkspaceFile(relPath: string): string {
  const abs = resolveScoped(relPath);
  if (!fs.existsSync(abs)) throw new Error(`File not found: ${relPath}`);
  return fs.readFileSync(abs, "utf8");
}

export function writeWorkspaceFileScoped(relPath: string, content: string): void {
  const abs = resolveScoped(relPath);
  fs.mkdirSync(path.dirname(abs), { recursive: true });
  fs.writeFileSync(abs, content, { mode: 0o600 });
}

/**
 * Executes a bash command inside the local workspace shell. Runs with the
 * workspace as cwd and a minimal environment — never the user's shell rc.
 */
export function runLocalShell(command: string, opts?: { cwd?: string; timeoutMs?: number }): Promise<ShellResult> {
  const layout = ensureWorkspaceLayout();
  const cwd = opts?.cwd ? resolveScoped(opts.cwd) : layout.root;
  const t0 = Date.now();

  return new Promise((resolve) => {
    const child = spawn("bash", ["-c", command], {
      cwd,
      env: {
        NODE_ENV: process.env.NODE_ENV || "production",
        PATH: process.env.PATH || "/usr/bin:/bin",
        HOME: getAppDataDir(),
        LANG: process.env.LANG || "C.UTF-8",
        OPENMUSE_SHELL: "1",
      },
      stdio: ["ignore", "pipe", "pipe"],
    }) as ChildProcessByStdio<null, Readable, Readable>;

    let output = "";
    const cap = (chunk: Buffer) => {
      if (output.length < MAX_OUTPUT) output += chunk.toString("utf8").slice(0, MAX_OUTPUT - output.length);
    };
    child.stdout.on("data", cap);
    child.stderr.on("data", cap);

    const timer = setTimeout(() => {
      child.kill("SIGKILL");
    }, opts?.timeoutMs ?? TIMEOUT_MS);

    child.on("close", (code: number | null) => {
      clearTimeout(timer);
      resolve({
        output: output.slice(0, MAX_OUTPUT),
        exitCode: code ?? -1,
        durationMs: Date.now() - t0,
        cwd,
      });
    });
    child.on("error", (err: Error) => {
      clearTimeout(timer);
      resolve({ output: String(err.message), exitCode: 127, durationMs: Date.now() - t0, cwd });
    });
  });
}

/** Lists workspace files for the Files panel. */
export function listWorkspaceFiles(relPath = ""): { name: string; kind: "file" | "dir"; sizeBytes: number; modifiedAt: number }[] {
  const abs = relPath ? resolveScoped(relPath) : ensureWorkspaceLayout().root;
  return fs
    .readdirSync(abs, { withFileTypes: true })
    .map((e) => {
      const p = path.join(abs, e.name);
      let size = 0;
      let mtime = 0;
      try {
        const st = fs.statSync(p);
        size = st.size;
        mtime = st.mtimeMs;
      } catch {
        /* ignore */
      }
      return { name: e.name, kind: e.isDirectory() ? ("dir" as const) : ("file" as const), sizeBytes: size, modifiedAt: mtime };
    })
    .sort((a, b) => (a.kind === b.kind ? a.name.localeCompare(b.name) : a.kind === "dir" ? -1 : 1));
}
