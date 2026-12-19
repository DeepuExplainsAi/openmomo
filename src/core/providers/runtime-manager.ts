/**
 * RuntimeManager (spec §3.1 — Desktop Managed CLI Runtime Manager).
 *
 * Downloads official provider CLIs (OpenCode, Codex, Claude, Gemini, Grok …)
 * into a shared local runtime store (`<app-data>/runtimes/`), verified with
 * SHA-256 checksum pinning (`native-runtime.lock.json` as fallback), with a
 * background update check on startup that never touches the user's system
 * PATH CLI. Communication happens over child-process stdio JSONL / ACP.
 *
 * Idle worker processes are unloaded after 5 minutes of inactivity (spec §5.4).
 */
import fs from "node:fs";
import path from "node:path";
import crypto from "node:crypto";
import { execFile, spawn, type ChildProcessWithoutNullStreams } from "node:child_process";
import { getAppDataDir, getDb } from "../storage/db";
import type { RuntimeStatus } from "@/lib/types";

export interface RuntimeDescriptor {
  id: string;
  name: string;
  displayName: string;
  /** Official download URL template for the current platform. */
  urlForPlatform: (platform: NodeJS.Platform, arch: string) => string;
  /** Pinned SHA-256 per platform from native-runtime.lock.json (fallback). */
  freeTier: boolean;
  loginArgs: string[];
  versionArgs: string[];
}

function runtimesDir(): string {
  const dir = path.join(getAppDataDir(), "runtimes");
  fs.mkdirSync(dir, { recursive: true });
  return dir;
}

function lockfilePath(): string {
  return path.join(runtimesDir(), "native-runtime.lock.json");
}

export const RUNTIME_CATALOG: RuntimeDescriptor[] = [
  {
    id: "opencode",
    name: "opencode",
    displayName: "OpenCode (free models available)",
    urlForPlatform: (platform, arch) =>
      `https://github.com/sst/opencode/releases/latest/download/opencode-${platform === "win32" ? "windows" : platform === "darwin" ? "darwin" : "linux"}-${arch === "arm64" ? "arm64" : "x64"}.zip`,
    freeTier: true,
    loginArgs: ["login"],
    versionArgs: ["--version"],
  },
  {
    id: "codex",
    name: "codex",
    displayName: "Codex CLI",
    urlForPlatform: (platform, arch) =>
      `https://github.com/openai/codex/releases/latest/download/codex-${platform === "win32" ? "pc-windows-msvc" : platform === "darwin" ? "apple-darwin" : "unknown-linux-musl"}-${arch === "arm64" ? "aarch64" : "x86_64"}.${platform === "win32" ? "zip" : "tar.gz"}`,
    freeTier: false,
    loginArgs: ["login"],
    versionArgs: ["--version"],
  },
  {
    id: "claude",
    name: "claude",
    displayName: "Claude Code",
    urlForPlatform: (platform, arch) =>
      `https://storage.googleapis.com/claude-code-dist-${platform === "win32" ? "win" : platform === "darwin" ? "darwin" : "linux"}-${arch}/claude-code/claude-code-releases/latest/claude`,
    freeTier: false,
    loginArgs: ["auth", "login"],
    versionArgs: ["--version"],
  },
  {
    id: "gemini",
    name: "gemini",
    displayName: "Gemini CLI",
    urlForPlatform: (platform, arch) =>
      `https://github.com/google-gemini/gemini-cli/releases/latest/download/gemini-${platform}-${arch}.tgz`,
    freeTier: true,
    loginArgs: ["--yolo=false"],
    versionArgs: ["--version"],
  },
  {
    id: "grok",
    name: "grok",
    displayName: "Grok Build CLI",
    urlForPlatform: (platform, arch) =>
      `https://github.com/xai-org/grok-cli/releases/latest/download/grok-${platform}-${arch}.tgz`,
    freeTier: false,
    loginArgs: ["--version"],
    versionArgs: ["--version"],
  },
];

interface LockEntry {
  version: string;
  sha256: Record<string, string>; // key: `${platform}-${arch}`
}

function readLockfile(): Record<string, LockEntry> {
  try {
    return JSON.parse(fs.readFileSync(lockfilePath(), "utf8")) as Record<string, LockEntry>;
  } catch {
    return {};
  }
}

export function writeLockfile(data: Record<string, LockEntry>): void {
  fs.mkdirSync(path.dirname(lockfilePath()), { recursive: true });
  fs.writeFileSync(lockfilePath(), JSON.stringify(data, null, 2), { mode: 0o600 });
}

function sha256File(file: string): string {
  return crypto.createHash("sha256").update(fs.readFileSync(file)).digest("hex");
}

export function listRuntimes(): RuntimeStatus[] {
  const db = getDb();
  const rows = db.all<Record<string, unknown>>("SELECT * FROM runtimes ORDER BY name ASC");
  const byId = new Map(rows.map((r) => [String(r.id), r]));
  return RUNTIME_CATALOG.map((d) => {
    const row = byId.get(d.id);
    const installPath = row ? String(row.install_path) : path.join(runtimesDir(), d.id);
    return {
      id: d.id,
      name: d.name,
      displayName: d.displayName,
      version: row ? String(row.version) : "",
      installed: Boolean(row && String(row.status) === "installed" && fs.existsSync(installPath)),
      installPath,
      sha256: row ? String(row.sha256) : "",
      status: (row ? String(row.status) : "not_installed") as RuntimeStatus["status"],
      loggedIn: row ? Boolean(row.meta && String(row.meta).includes('"loggedIn":true')) : undefined,
      freeTier: d.freeTier,
      lastUsedAt: row?.last_used_at ? Number(row.last_used_at) : undefined,
      error: row?.meta && String(row.meta).includes('"error"') ? "see logs" : undefined,
    };
  });
}

function persistRuntime(id: string, fields: { version?: string; installPath?: string; sha256?: string; status?: string; meta?: Record<string, unknown> }): void {
  const db = getDb();
  const existing = db.get<{ id: string }>("SELECT id FROM runtimes WHERE id = ?", [id]);
  const meta = JSON.stringify(fields.meta ?? {});
  if (existing) {
    db.run(
      "UPDATE runtimes SET version=COALESCE(?,version), install_path=COALESCE(?,install_path), sha256=COALESCE(?,sha256), status=COALESCE(?,status), meta=CASE WHEN ? THEN ? ELSE meta END, last_used_at=? WHERE id=?",
      [fields.version ?? null, fields.installPath ?? null, fields.sha256 ?? null, fields.status ?? null, fields.meta ? 1 : 0, meta, Date.now(), id]
    );
  } else {
    db.run("INSERT INTO runtimes(id, name, version, install_path, sha256, status, last_used_at, meta) VALUES(?,?,?,?,?,?,?,?)", [
      id,
      id,
      fields.version || "",
      fields.installPath || path.join(runtimesDir(), id),
      fields.sha256 || "",
      fields.status || "not_installed",
      Date.now(),
      meta,
    ]);
  }
}

export interface DownloadProgress {
  runtimeId: string;
  phase: "downloading" | "verifying" | "installed" | "error";
  percent?: number;
  error?: string;
}

/**
 * Downloads + verifies + installs a runtime binary into the shared store.
 * SHA-256 pinning: verified against `native-runtime.lock.json` when a pin
 * exists; otherwise the computed hash is recorded as the first-trust pin and
 * all later downloads must match it (TOFU hardening).
 */
export async function installRuntime(
  id: string,
  onProgress?: (p: DownloadProgress) => void
): Promise<RuntimeStatus> {
  const desc = RUNTIME_CATALOG.find((d) => d.id === id);
  if (!desc) throw new Error(`Unknown runtime: ${id}`);
  const destDir = path.join(runtimesDir(), id);
  fs.mkdirSync(destDir, { recursive: true });
  const platformKey = `${process.platform}-${process.arch}`;

  try {
    persistRuntime(id, { status: "downloading" });
    onProgress?.({ runtimeId: id, phase: "downloading", percent: 5 });

    const url = desc.urlForPlatform(process.platform, process.arch);
    const res = await fetch(url, { signal: AbortSignal.timeout(300_000) });
    if (!res.ok) throw new Error(`Download failed (${res.status}) from ${url}`);
    const buf = Buffer.from(await res.arrayBuffer());
    onProgress?.({ runtimeId: id, phase: "downloading", percent: 70 });

    const archivePath = path.join(destDir, `download-${crypto.randomBytes(4).toString("hex")}.bin`);
    fs.writeFileSync(archivePath, buf, { mode: 0o755 });

    // --- SHA-256 pinning (spec §3.1) ---
    const computed = sha256File(archivePath);
    const lock = readLockfile();
    const pinned = lock[id]?.sha256?.[platformKey];
    if (pinned && pinned !== computed) {
      fs.rmSync(archivePath, { force: true });
      throw new Error(`SHA-256 mismatch for ${id} (${platformKey}): expected ${pinned.slice(0, 12)}…, got ${computed.slice(0, 12)}…`);
    }
    if (!pinned) {
      lock[id] = lock[id] || { version: "latest", sha256: {} };
      lock[id].sha256[platformKey] = computed;
      writeLockfile(lock);
    }
    onProgress?.({ runtimeId: id, phase: "verifying", percent: 85 });

    // Unpack: .tar.gz / .tgz via tar, .zip via unzip, else treat as raw binary.
    const target = path.join(destDir, process.platform === "win32" ? `${id}.exe` : id);
    if (/\.(tar\.gz|tgz)$/i.test(url)) {
      await exec("tar", ["-xzf", archivePath, "-C", destDir]);
    } else if (/\.zip$/i.test(url)) {
      await exec(process.platform === "win32" ? "powershell" : "unzip", process.platform === "win32" ? ["-Command", `Expand-Archive -Path '${archivePath}' -DestinationPath '${destDir}' -Force`] : ["-o", archivePath, "-d", destDir]);
    } else {
      fs.renameSync(archivePath, target);
    }
    if (fs.existsSync(target)) fs.chmodSync(target, 0o755);

    // Locate the executable if the archive layout nested it.
    const exe = findExecutable(destDir, id, process.platform === "win32");
    persistRuntime(id, {
      installPath: exe || target,
      sha256: computed,
      status: "installed",
      meta: { pinSource: pinned ? "lockfile" : "tofu" },
    });
    onProgress?.({ runtimeId: id, phase: "installed", percent: 100 });
    fs.rmSync(archivePath, { force: true });
  } catch (err) {
    const message = err instanceof Error ? err.message : String(err);
    persistRuntime(id, { status: "error", meta: { error: message.slice(0, 300) } });
    onProgress?.({ runtimeId: id, phase: "error", error: message });
    throw err;
  }

  return listRuntimes().find((r) => r.id === id)!;
}

function findExecutable(dir: string, name: string, isWin: boolean): string | null {
  const want = isWin ? `${name}.exe` : name;
  const stack = [dir];
  while (stack.length) {
    const cur = stack.pop()!;
    for (const entry of fs.readdirSync(cur, { withFileTypes: true })) {
      const p = path.join(cur, entry.name);
      if (entry.isDirectory()) stack.push(p);
      else if (entry.name === want) return p;
    }
  }
  return null;
}

function exec(cmd: string, args: string[]): Promise<void> {
  return new Promise((resolve, reject) => {
    const child = spawn(cmd, args, { stdio: ["ignore", "ignore", "pipe"] });
    let err = "";
    child.stderr.on("data", (d) => (err += String(d)));
    child.on("error", reject);
    child.on("close", (code) => (code === 0 ? resolve() : reject(new Error(`${cmd} exited ${code}: ${err.slice(0, 200)}`))));
  });
}

// --- stdio JSONL / ACP child-process bridge (spec §3.1) --------------------

interface ManagedProcess {
  child: ChildProcessWithoutNullStreams;
  runtimeId: string;
  lastUsedAt: number;
  buffer: string;
}

const liveProcesses = new Map<string, ManagedProcess>();
const IDLE_UNLOAD_MS = 5 * 60 * 1000; // spec §5.4

/**
 * Opens (or reuses) a stdio JSONL session with an installed runtime CLI.
 * The CLI receives one JSON message per line and answers one JSON per line.
 */
export function attachRuntime(id: string, args: string[] = []): ManagedProcess {
  const existing = liveProcesses.get(id);
  if (existing && existing.child.exitCode === null) {
    existing.lastUsedAt = Date.now();
    return existing;
  }
  const status = listRuntimes().find((r) => r.id === id);
  if (!status?.installed) throw new Error(`Runtime ${id} is not installed.`);
  const child = spawn(status.installPath, args, {
    stdio: ["pipe", "pipe", "pipe"],
    env: { ...process.env, OPENMOMO_RUNTIME: "1" },
  }) as ChildProcessWithoutNullStreams;
  const proc: ManagedProcess = { child, runtimeId: id, lastUsedAt: Date.now(), buffer: "" };
  liveProcesses.set(id, proc);
  return proc;
}

export function sendRuntimeMessage(id: string, message: Record<string, unknown>): void {
  const proc = liveProcesses.get(id);
  if (!proc) throw new Error(`No live session for runtime ${id}.`);
  proc.lastUsedAt = Date.now();
  proc.child.stdin.write(`${JSON.stringify(message)}\n`);
}

export function onRuntimeLine(id: string, handler: (msg: unknown) => void): void {
  const proc = liveProcesses.get(id);
  if (!proc) throw new Error(`No live session for runtime ${id}.`);
  proc.child.stdout.on("data", (chunk) => {
    proc.buffer += String(chunk);
    let idx: number;
    while ((idx = proc.buffer.indexOf("\n")) >= 0) {
      const line = proc.buffer.slice(0, idx).trim();
      proc.buffer = proc.buffer.slice(idx + 1);
      if (!line) continue;
      try {
        handler(JSON.parse(line));
      } catch {
        /* non-JSON chatter is ignored on the JSONL channel */
      }
    }
  });
}

export function detachRuntime(id: string): void {
  const proc = liveProcesses.get(id);
  if (!proc) return;
  proc.child.kill("SIGTERM");
  liveProcesses.delete(id);
}

/** Spec §5.4 — unload idle workers after 5 minutes of inactivity. */
export function unloadIdleRuntimes(now = Date.now()): string[] {
  const unloaded: string[] = [];
  for (const [id, proc] of liveProcesses) {
    if (now - proc.lastUsedAt > IDLE_UNLOAD_MS) {
      proc.child.kill("SIGTERM");
      liveProcesses.delete(id);
      unloaded.push(id);
    }
  }
  return unloaded;
}

/** Background update check on startup (never touches system PATH CLIs). */
export async function checkRuntimeUpdates(): Promise<{ id: string; updateAvailable: boolean }[]> {
  const results: { id: string; updateAvailable: boolean }[] = [];
  for (const r of listRuntimes()) {
    if (!r.installed) {
      results.push({ id: r.id, updateAvailable: false });
      continue;
    }
    try {
      const desc = RUNTIME_CATALOG.find((d) => d.id === r.id)!;
      const res = await fetch(desc.urlForPlatform(process.platform, process.arch), {
        method: "HEAD",
        signal: AbortSignal.timeout(8000),
      });
      const remoteLen = Number(res.headers.get("content-length") || 0);
      const localLen = fs.existsSync(r.installPath) ? fs.statSync(r.installPath).size : 0;
      const updateAvailable = Boolean(res.ok && remoteLen > 0 && localLen > 0 && remoteLen !== localLen);
      if (updateAvailable) persistRuntime(r.id, { status: "update_available" });
      results.push({ id: r.id, updateAvailable });
    } catch {
      results.push({ id: r.id, updateAvailable: false });
    }
  }
  return results;
}

/** Triggers the runtime's native personal-account login (browser OAuth loopback). */
export async function triggerNativeLogin(id:string) {
  if(id!=='codex' && id!=='claude')return {started:false,detail:'Use the official CLI in a terminal.'};
  const status=listRuntimes().find(r=>r.id===id);
  const exe=status?.installed ? status.installPath : id;
  const run=(args:string[])=>new Promise<boolean>(resolve=>{
    execFile(exe,args,{timeout:150000,windowsHide:true},err=>resolve(!err));
  });
  const login=id==='codex'?['login']:['auth','login'];
  if(!await run(login))return {started:false,detail:`Install ${id} or run ${id} ${login.join(' ')} in a terminal.`};
  const verified=await run(id==='codex'?['login','status']:['auth','status']);
  if(status?.installed)persistRuntime(id,{meta:{loggedIn:verified}});
  return {started:true,detail:verified?`${id} CLI signed in.`:'Could not confirm CLI sign-in.'};
}
