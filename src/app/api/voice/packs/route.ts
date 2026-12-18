export const dynamic = 'force-dynamic';
export const revalidate = 0;
/**
 * /api/voice/packs — Downloadable Local ONNX Voice Manager (spec §4.2).
 *   GET  → pack catalog + install statuses (+ engine binary status)
 *   POST { action: "install", packId }  → download + SHA-256 verify
 *   POST { action: "delete",  packId }  → one-tap delete to reclaim storage
 *   POST { action: "install_engine", engine } → piper / whisper CLI binaries
 */
import { NextResponse } from "next/server";
import fs from "node:fs";
import path from "node:path";
import crypto from "node:crypto";
import { spawn } from "node:child_process";
import { listVoicePacks, installVoicePack, deleteVoicePack } from "@/core/voice/manager";
import { getAppDataDir } from "@/core/storage/db";
import { sanitizeErrorMessage } from "@/lib/security";

interface EngineDescriptor {
  id: "piper" | "whisper";
  urlForPlatform: (platform: NodeJS.Platform, arch: string) => string;
}

const ENGINES: EngineDescriptor[] = [
  {
    id: "piper",
    urlForPlatform: (platform, arch) =>
      `https://github.com/rhasspy/piper/releases/download/2023.11.14-2/piper_${platform === "win32" ? "windows" : platform === "darwin" ? "macos" : "linux"}_${arch === "arm64" ? "aarch64" : "x86_64"}.tar.gz`,
  },
  {
    id: "whisper",
    urlForPlatform: (platform, arch) =>
      `https://github.com/ggml-org/whisper.cpp/releases/latest/download/whisper-bin-${platform === "win32" ? "win64" : platform === "darwin" ? (arch === "arm64" ? "macos-arm64" : "macos-x64") : "ubuntu-x64"}.zip`,
  },
];

function engineDir(engine: string): string {
  const dir = path.join(getAppDataDir(), "runtimes", engine);
  fs.mkdirSync(dir, { recursive: true });
  return dir;
}

function engineInstalled(engine: string): boolean {
  const bin = path.join(engineDir(engine), engine === "piper" ? (process.platform === "win32" ? "piper.exe" : "piper") : process.platform === "win32" ? "whisper-cli.exe" : "whisper-cli");
  return fs.existsSync(bin);
}

export async function GET() {
  return NextResponse.json({
    packs: listVoicePacks(),
    engines: ENGINES.map((e) => ({ id: e.id, installed: engineInstalled(e.id) })),
  });
}

export async function POST(req: Request) {
  try {
    const body = (await req.json()) as { action: "install" | "delete" | "install_engine"; packId?: string; engine?: string };

    if (body.action === "install") {
      const pack = await installVoicePack(String(body.packId || ""));
      return NextResponse.json({ ok: true, pack });
    }
    if (body.action === "delete") {
      return NextResponse.json({ ok: true, ...deleteVoicePack(String(body.packId || "")) });
    }
    if (body.action === "install_engine") {
      const engine = ENGINES.find((e) => e.id === body.engine);
      if (!engine) return NextResponse.json({ error: "Unknown engine." }, { status: 400 });
      const url = engine.urlForPlatform(process.platform, process.arch);
      const res = await fetch(url, { signal: AbortSignal.timeout(300_000) });
      if (!res.ok) return NextResponse.json({ error: `Engine download failed (${res.status}).` }, { status: 502 });
      const buf = Buffer.from(await res.arrayBuffer());
      const dir = engineDir(engine.id);
      const archive = path.join(dir, `engine-${crypto.randomBytes(4).toString("hex")}.bin`);
      fs.writeFileSync(archive, buf);
      if (/\.zip$/i.test(url)) {
        await new Promise<void>((resolve, reject) => {
          const child = spawn("unzip", ["-o", archive, "-d", dir], { stdio: "ignore" });
          child.on("close", (c) => (c === 0 ? resolve() : reject(new Error("unzip failed"))));
          child.on("error", reject);
        });
      } else {
        await new Promise<void>((resolve, reject) => {
          const child = spawn("tar", ["-xzf", archive, "-C", dir], { stdio: "ignore" });
          child.on("close", (c) => (c === 0 ? resolve() : reject(new Error("tar failed"))));
          child.on("error", reject);
        });
      }
      fs.rmSync(archive, { force: true });
      // Ensure binary is executable and discoverable at the expected path.
      const wanted = engine.id === "piper" ? "piper" : "whisper-cli";
      const stack = [dir];
      while (stack.length) {
        const cur = stack.pop()!;
        for (const e of fs.readdirSync(cur, { withFileTypes: true })) {
          const p = path.join(cur, e.name);
          if (e.isDirectory()) stack.push(p);
          else if (e.name.replace(/\.exe$/, "") === wanted || e.name.startsWith(wanted)) {
            try {
              fs.chmodSync(p, 0o755);
            } catch {
              /* ignore */
            }
            const canonical = path.join(dir, process.platform === "win32" ? `${wanted}.exe` : wanted);
            if (p !== canonical && !fs.existsSync(canonical)) fs.copyFileSync(p, canonical);
          }
        }
      }
      return NextResponse.json({ ok: true, engine: engine.id, installed: engineInstalled(engine.id) });
    }
    return NextResponse.json({ error: "Unknown action." }, { status: 400 });
  } catch (err) {
    return NextResponse.json({ error: sanitizeErrorMessage(err) }, { status: 500 });
  }
}
