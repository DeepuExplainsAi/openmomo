export const dynamic = 'force-dynamic';
export const revalidate = 0;
/**
 * /api/providers — Universal API Key Box backend (spec §3.2).
 *   POST { action: "detect",  apiKey }        → prefix + live /v1/models probe
 *   POST { action: "save",    apiKey, providerId, name?, baseUrl? }
 *        → seal into vault, fetch live models, FREE-first sort, and the
 *          response explicitly confirms the input box must clear.
 *   POST { action: "delete",  providerId }
 *   GET                       → provider + model catalog for the picker
 */
import { NextResponse } from "next/server";
import { detectAndProbe } from "@/core/providers/detect";
import { fetchLiveModels, saveProviderModels, listAllModels, toModelRecord, sortModelsFreeFirst } from "@/core/providers/models";
import { sealSecret, deleteSecret } from "@/core/providers/vault";
import { upsertProvider, deleteProvider, listProviders, isProviderConfigured } from "@/core/providers/provider-manager";
import { loadState, saveState } from "@/lib/store";
import { sanitizeErrorMessage } from "@/lib/security";

export async function GET() {
  const providers = listProviders().map((p) => ({ ...p, configured: isProviderConfigured(p), keyRef: undefined }));
  return NextResponse.json({ providers, models: sortModelsFreeFirst(listAllModels()) });
}

export async function POST(req: Request) {
  try {
    const body = (await req.json()) as {
      action: "detect" | "save" | "delete";
      apiKey?: string;
      providerId?: string;
      name?: string;
      baseUrl?: string;
      model?: string;
    };

    if (body.action === "detect") {
      const apiKey = String(body.apiKey || "").trim();
      const result = await detectAndProbe(apiKey);
      return NextResponse.json({
        ok: result.ok,
        detection: result.resolved,
        models: result.modelIds.slice(0, 300),
        error: result.error,
      });
    }

    if (body.action === "save") {
      const apiKey = String(body.apiKey || "").trim();
      if (apiKey.length < 8) return NextResponse.json({ error: "API key is too short." }, { status: 400 });

      // Live detection unless an explicit provider is passed.
      let detection = null as null | { providerId: string; providerName: string; baseUrl: string };
      let modelIds: string[] = [];
      if (body.providerId && body.baseUrl) {
        detection = { providerId: body.providerId, providerName: body.name || body.providerId, baseUrl: body.baseUrl };
      } else {
        const probe = await detectAndProbe(apiKey);
        if (probe.resolved) {
          detection = {
            providerId: probe.resolved.providerId,
            providerName: probe.resolved.providerName,
            baseUrl: probe.resolved.baseUrl,
          };
          modelIds = probe.modelIds;
        }
      }
      if (!detection) return NextResponse.json({ error: "Could not detect a provider for this key." }, { status: 400 });

      if (!modelIds.length && detection.baseUrl) {
        try {
          modelIds = (await fetchLiveModels(detection.baseUrl, apiKey)).map((m) => m.id);
        } catch {
          modelIds = [];
        }
      }

      const sealed = sealSecret(apiKey);
      upsertProvider({
        id: detection.providerId,
        kind: "api_key",
        name: detection.providerName,
        baseUrl: detection.baseUrl,
        defaultModel: body.model || modelIds[0] || "",
        keyRef: sealed.ref,
      });

      const records = modelIds.map((id) => toModelRecord(detection!.providerId, { id }, "live"));
      if (records.length > 0) saveProviderModels(detection.providerId, records);

      // Auto-select first FREE model in the picker (spec §3.2).
      const freeFirst = sortModelsFreeFirst(records);
      const state = loadState();
      state.settings.llmProvider = detection.providerId;
      if (freeFirst.length > 0) state.settings.llmModel = freeFirst[0].modelId;
      saveState(state);

      return NextResponse.json({
        ok: true,
        provider: { id: detection.providerId, name: detection.providerName },
        models: freeFirst.map((m) => ({ id: m.modelId, label: m.label, isFree: m.isFree })),
        // Spec §3.2: "immediately clear/reset the input box".
        clearInput: true,
      });
    }

    if (body.action === "delete") {
      const id = String(body.providerId || "");
      const providers = listProviders();
      const p = providers.find((x) => x.id === id);
      if (p?.keyRef) deleteSecret(p.keyRef);
      deleteProvider(id);
      return NextResponse.json({ ok: true, clearInput: true });
    }

    return NextResponse.json({ error: "Unknown action." }, { status: 400 });
  } catch (err) {
    return NextResponse.json({ error: sanitizeErrorMessage(err) }, { status: 500 });
  }
}
