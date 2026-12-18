export const dynamic = 'force-dynamic';
export const revalidate = 0;
/**
 * /api/local-models — spec §3.3 Local Models.
 *   GET  → auto-detected local OpenAI-compatible servers (Ollama / LM Studio /
 *          llama.cpp) with their installed models.
 *   POST { action: "connect", providerId, baseUrl, model }
 *        → registers a local provider record (no key needed).
 *   POST { action: "delete_gguf", modelId } → one-tap delete to reclaim storage
 *        (Android on-device GGUF models).
 */
import { NextResponse } from "next/server";
import fs from "node:fs";
import path from "node:path";
import { scanLocalServers, probeCustomLocalServer } from "@/core/providers/local";
import { upsertProvider, deleteProvider } from "@/core/providers/provider-manager";
import { saveProviderModels, toModelRecord } from "@/core/providers/models";
import { getAppDataDir } from "@/core/storage/db";
import { sanitizeErrorMessage } from "@/lib/security";

export async function GET() {
  const servers = await scanLocalServers();
  return NextResponse.json({ servers });
}

export async function POST(req: Request) {
  try {
    const body = (await req.json()) as {
      action: "connect" | "probe" | "delete_gguf";
      providerId?: string;
      baseUrl?: string;
      model?: string;
      name?: string;
      modelId?: string;
    };

    if (body.action === "probe") {
      const server = await probeCustomLocalServer(String(body.baseUrl || ""));
      return NextResponse.json({ server });
    }

    if (body.action === "connect") {
      const baseUrl = String(body.baseUrl || "").trim();
      if (!baseUrl) return NextResponse.json({ error: "baseUrl is required." }, { status: 400 });
      const id = String(body.providerId || `local-${Date.now()}`);
      upsertProvider({
        id,
        kind: "local",
        name: body.name || "Local model server",
        baseUrl,
        defaultModel: body.model || "",
      });
      // Register the server's models in the picker (FREE badge — local = $0).
      const probed = await probeCustomLocalServer(baseUrl);
      if (probed.reachable && probed.models.length > 0) {
        saveProviderModels(
          id,
          probed.models.map((m) => toModelRecord(id, { id: m.id, name: m.name, pricing: { prompt: "0", completion: "0" } }, "local"))
        );
      }
      return NextResponse.json({ ok: true, providerId: id, models: probed.models });
    }

    if (body.action === "delete_gguf") {
      // One-tap model delete to reclaim storage (spec §3.3 Android).
      const modelsDir = path.join(getAppDataDir(), "models");
      const safe = String(body.modelId || "").replace(/[^a-zA-Z0-9._-]/g, "");
      const target = path.join(modelsDir, safe);
      let freed = 0;
      if (safe && target.startsWith(modelsDir + path.sep) && fs.existsSync(target)) {
        freed = fs.statSync(target).size;
        fs.rmSync(target, { force: true });
      }
      deleteProvider(`gguf:${safe}`);
      return NextResponse.json({ ok: true, freedBytes: freed });
    }

    return NextResponse.json({ error: "Unknown action." }, { status: 400 });
  } catch (err) {
    return NextResponse.json({ error: sanitizeErrorMessage(err) }, { status: 500 });
  }
}
