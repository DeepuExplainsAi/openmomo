/**
 * Live model catalog (spec §3.2): fetch all live available models for a key,
 * sort FREE ($0 / ":free" / zero-cost tier) models at the very top with a
 * FREE pill badge, persist to the SQLite `models` table.
 */
import type { ModelRecord } from "@/lib/types";
import { getDb } from "../storage/db";

export interface RawModel {
  id: string;
  name?: string;
  context_length?: number;
  pricing?: { prompt?: string | number; completion?: string | number };
}

/** FREE-tier heuristics (spec §3.2 step 2). */
export function isFreeModel(m: RawModel): boolean {
  const id = (m.id || "").toLowerCase();
  if (id.includes(":free")) return true;
  const prompt = Number(m.pricing?.prompt ?? NaN);
  const completion = Number(m.pricing?.completion ?? NaN);
  if (Number.isFinite(prompt) && Number.isFinite(completion) && prompt === 0 && completion === 0) return true;
  if (!m.pricing && /(^|[-_:])(free|gratis)([-_:]|$)/.test(id)) return true;
  return false;
}

/** FREE first, then alphabetical label. */
export function sortModelsFreeFirst(models: ModelRecord[]): ModelRecord[] {
  return [...models].sort((a, b) => {
    if (a.isFree !== b.isFree) return a.isFree ? -1 : 1;
    return a.label.localeCompare(b.label);
  });
}

export function toModelRecord(providerId: string, raw: RawModel, source: ModelRecord["source"]): ModelRecord {
  const prompt = Number(raw.pricing?.prompt ?? 0);
  const completion = Number(raw.pricing?.completion ?? 0);
  return {
    id: `${providerId}:${raw.id}`,
    providerId,
    modelId: raw.id,
    label: raw.name || raw.id,
    contextLength: raw.context_length,
    pricing: raw.pricing ? { prompt: Number.isFinite(prompt) ? prompt : 0, completion: Number.isFinite(completion) ? completion : 0 } : undefined,
    isFree: isFreeModel(raw),
    source,
    fetchedAt: Date.now(),
  };
}

/** Persists a provider's live model list (replacing its previous rows). */
export function saveProviderModels(providerId: string, records: ModelRecord[]): void {
  const db = getDb();
  db.transaction(() => {
    db.run("DELETE FROM models WHERE provider_id = ?", [providerId]);
    for (const m of sortModelsFreeFirst(records)) {
      db.run(
        "INSERT OR REPLACE INTO models(id, provider_id, model_id, label, context_length, pricing, is_free, source, fetched_at) VALUES(?,?,?,?,?,?,?,?,?)",
        [m.id, m.providerId, m.modelId, m.label, m.contextLength ?? null, m.pricing ? JSON.stringify(m.pricing) : null, m.isFree ? 1 : 0, m.source, m.fetchedAt]
      );
    }
  });
}

export function listProviderModels(providerId: string): ModelRecord[] {
  return sortModelsFreeFirst(rawListProviderModels(providerId));
}

function rawListProviderModels(providerId: string): ModelRecord[] {
  const db = getDb();
  const rows = db.all<Record<string, unknown>>("SELECT * FROM models WHERE provider_id = ? ORDER BY is_free DESC, label ASC", [providerId]);
  return rows.map((m) => ({
    id: String(m.id),
    providerId: String(m.provider_id),
    modelId: String(m.model_id),
    label: String(m.label),
    contextLength: m.context_length ? Number(m.context_length) : undefined,
    pricing: m.pricing ? (JSON.parse(String(m.pricing)) as { prompt: number; completion: number }) : undefined,
    isFree: Boolean(m.is_free),
    source: String(m.source) as ModelRecord["source"],
    fetchedAt: Number(m.fetched_at),
  }));
}

export function listAllModels(): ModelRecord[] {
  const db = getDb();
  const rows = db.all<Record<string, unknown>>("SELECT * FROM models ORDER BY is_free DESC, label ASC");
  return rows.map((m) => ({
    id: String(m.id),
    providerId: String(m.provider_id),
    modelId: String(m.model_id),
    label: String(m.label),
    contextLength: m.context_length ? Number(m.context_length) : undefined,
    pricing: m.pricing ? (JSON.parse(String(m.pricing)) as { prompt: number; completion: number }) : undefined,
    isFree: Boolean(m.is_free),
    source: String(m.source) as ModelRecord["source"],
    fetchedAt: Number(m.fetched_at),
  }));
}

/** Fetch live models for an arbitrary OpenAI-compatible endpoint + key. */
export async function fetchLiveModels(baseUrl: string, apiKey: string, timeoutMs = 15_000): Promise<RawModel[]> {
  const url = baseUrl.endsWith("/") ? `${baseUrl}models` : `${baseUrl}/models`;
  const res = await fetch(url, {
    headers: { Authorization: `Bearer ${apiKey}`, "x-goog-api-key": apiKey, "x-api-key": apiKey },
    signal: AbortSignal.timeout(timeoutMs),
  });
  if (!res.ok) {
    throw new Error(`Model fetch failed (${res.status}).`);
  }
  const data = (await res.json()) as { data?: RawModel[] };
  return Array.isArray(data.data) ? data.data : [];
}
