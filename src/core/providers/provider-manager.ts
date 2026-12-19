/**
 * ProviderManager (spec §3) — replaces the old src/lib/llm.ts with the unified
 * 3-way provider system:
 *   1. Subscription (managed CLI runtimes / OAuth sessions)
 *   2. Universal API-key providers (OpenAI-compatible, vault-sealed keys)
 *   3. Local models (Ollama / LM Studio / llama.cpp / GGUF)
 *
 * Every kind resolves to an OpenAI-compatible chat transport so one streaming
 * client serves them all.
 */
import OpenAI from "openai";
import type { LlmProviderKind, ModelRecord, ProviderRecord, RuntimeSettings } from "@/lib/types";
import { getDb } from "../storage/db";
import { openSecret, hasSecret } from "./vault";
import { listProviderModels, listAllModels } from "./models";
import { validateExternalUrl } from "@/lib/security";

export interface ResolvedChatConfig {
  providerId: string;
  kind: LlmProviderKind;
  model: string;
  baseURL: string;
  apiKey: string;
  extraHeaders?: Record<string, string>;
}

export function listProviders(): ProviderRecord[] {
  const db = getDb();
  return db.all<Record<string, unknown>>("SELECT * FROM providers ORDER BY created_at ASC").map((p) => ({
    id: String(p.id),
    kind: String(p.kind) as LlmProviderKind,
    name: String(p.name),
    baseUrl: String(p.base_url),
    defaultModel: (p.default_model as string) ?? undefined,
    keyRef: (p.key_ref as string) ?? undefined,
    createdAt: String(p.created_at),
  }));
}

export function getProvider(id: string): ProviderRecord | null {
  const db = getDb();
  const p = db.get<Record<string, unknown>>("SELECT * FROM providers WHERE id = ?", [id]);
  if (!p) return null;
  return {
    id: String(p.id),
    kind: String(p.kind) as LlmProviderKind,
    name: String(p.name),
    baseUrl: String(p.base_url),
    defaultModel: (p.default_model as string) ?? undefined,
    keyRef: (p.key_ref as string) ?? undefined,
    createdAt: String(p.created_at),
  };
}

export function upsertProvider(p: Omit<ProviderRecord, "createdAt"> & { createdAt?: string }): ProviderRecord {
  const db = getDb();
  const createdAt = p.createdAt || new Date().toISOString();
  db.run(
    "INSERT INTO providers(id, kind, name, base_url, default_model, key_ref, meta, created_at) VALUES(?,?,?,?,?,?,'{}',?) ON CONFLICT(id) DO UPDATE SET kind=excluded.kind, name=excluded.name, base_url=excluded.base_url, default_model=excluded.default_model, key_ref=excluded.key_ref",
    [p.id, p.kind, p.name, p.baseUrl, p.defaultModel ?? null, p.keyRef ?? null, createdAt]
  );
  return { ...p, createdAt };
}

export function deleteProvider(id: string): void {
  const db = getDb();
  db.run("DELETE FROM providers WHERE id = ?", [id]);
  db.run("DELETE FROM models WHERE provider_id = ?", [id]);
}

/**
 * Resolves the active chat configuration from settings: subscription runtime,
 * vault-sealed API key, or local server. Never leaks credentials to third-party
 * endpoints (each provider's own key is used for that provider only).
 */
export function resolveChatConfig(settings: RuntimeSettings): ResolvedChatConfig | null {
  const providerId = settings.llmProvider;
  const provider = providerId ? getProvider(providerId) : null;
  const model = settings.llmModel || provider?.defaultModel || "";

  if (!provider) {
    // Legacy fallback: custom base URL + env key (keeps old deployments working).
    const rawBase = (settings.customBaseUrl || process.env.CUSTOM_LLM_BASE_URL || "").trim();
    const envKey = (process.env.CUSTOM_LLM_API_KEY || "").trim();
    if (!rawBase || !envKey) return null;
    const baseURL = validateExternalUrl(rawBase, { allowLoopbackHttp: true, fieldName: "Custom LLM Base URL" });
    return { providerId: "custom", kind: "api_key", model: model || "default", baseURL, apiKey: envKey };
  }

  let apiKey = "";
  if (provider.kind === "api_key") {
    apiKey = (provider.keyRef && openSecret(provider.keyRef)) || "";
    if (!apiKey) return null;
  } else if (provider.kind === "local" || provider.kind === "subscription") {
    // Local servers take any non-empty token; subscription CLIs bridge through
    // their runtime with a local token.
    apiKey = (provider.keyRef && openSecret(provider.keyRef)) || "local-no-key";
  }

  const baseURL = validateExternalUrl(provider.baseUrl, {
    allowLoopbackHttp: true,
    fieldName: "Provider base URL",
  });

  const extraHeaders: Record<string, string> | undefined =
    provider.id.startsWith("openrouter")
      ? { "HTTP-Referer": "https://openmomo.local", "X-Title": "OpenMomo" }
      : undefined;

  return {
    providerId: provider.id,
    kind: provider.kind,
    model: model || provider.defaultModel || "default",
    baseURL: provider.kind === "api_key" || baseURL.endsWith("/v1") ? baseURL : `${baseURL.replace(/\/$/, "")}/v1`,
    apiKey,
    extraHeaders,
  };
}

export function createChatClient(cfg: ResolvedChatConfig): OpenAI {
  return new OpenAI({
    apiKey: cfg.apiKey,
    baseURL: cfg.baseURL,
    defaultHeaders: cfg.extraHeaders,
  });
}

/** Model list for the picker: active provider's models first, then all. */
export function modelsForPicker(providerId?: string): ModelRecord[] {
  if (providerId) return listProviderModels(providerId);
  return listAllModels();
}

export function isProviderConfigured(p: ProviderRecord): boolean {
  if (p.kind === "api_key") return hasSecret(p.keyRef);
  return Boolean(p.baseUrl);
}

export { openSecret };
