/**
 * Universal auto-detect API key heuristics (spec §3.2).
 * Paste & auto-detect: identify the provider via key prefix heuristics,
 * confirmed by a live `GET /v1/models` probe. Zero per-provider forms.
 */
import type { KeyDetection } from "@/lib/types";

export interface PrefixRule {
  providerId: string;
  providerName: string;
  baseUrl: string;
  test: (key: string) => boolean;
}

const RULES: PrefixRule[] = [
  {
    providerId: "openrouter",
    providerName: "OpenRouter",
    baseUrl: "https://openrouter.ai/api/v1",
    test: (k) => k.startsWith("sk-or-v1-"),
  },
  {
    providerId: "gemini",
    providerName: "Google Gemini",
    baseUrl: "https://generativelanguage.googleapis.com/v1beta/openai",
    test: (k) => /^AIza[0-9A-Za-z_\-]{30,}$/.test(k),
  },
  {
    providerId: "groq",
    providerName: "Groq",
    baseUrl: "https://api.groq.com/openai/v1",
    test: (k) => k.startsWith("gsk_"),
  },
  {
    providerId: "anthropic",
    providerName: "Anthropic",
    baseUrl: "https://api.anthropic.com/v1",
    test: (k) => k.startsWith("sk-ant-"),
  },
  {
    providerId: "deepseek",
    providerName: "DeepSeek",
    baseUrl: "https://api.deepseek.com/v1",
    test: (k) => /^sk-[a-f0-9]{24,}$/.test(k) && !k.startsWith("sk-ant-"),
  },
  {
    providerId: "openai",
    providerName: "OpenAI",
    baseUrl: "https://api.openai.com/v1",
    test: (k) => k.startsWith("sk-") && !k.startsWith("sk-ant-") && !k.startsWith("sk-or-"),
  },
  {
    providerId: "mistral",
    providerName: "Mistral",
    baseUrl: "https://api.mistral.ai/v1",
    test: (k) => /^[a-f0-9]{32}$/.test(k),
  },
  {
    providerId: "xai",
    providerName: "xAI Grok",
    baseUrl: "https://api.x.ai/v1",
    test: (k) => k.startsWith("xai-"),
  },
  {
    providerId: "together",
    providerName: "Together AI",
    baseUrl: "https://api.together.xyz/v1",
    test: (k) => /^together_[a-f0-9]{20,}$/.test(k),
  },
  {
    providerId: "fireworks",
    providerName: "Fireworks AI",
    baseUrl: "https://api.fireworks.ai/inference/v1",
    test: (k) => /^fw_[a-zA-Z0-9]{20,}$/.test(k),
  },
];

/**
 * Prefix-first detection. Returns candidates ordered by confidence; the caller
 * confirms with a live /v1/models probe (see probeModels).
 */
export function detectKeyCandidates(apiKey: string): KeyDetection[] {
  const key = apiKey.trim();
  const hits = RULES.filter((r) => r.test(key)).map(
    (r): KeyDetection => ({
      providerId: r.providerId,
      providerName: r.providerName,
      baseUrl: r.baseUrl,
      kind: "api_key",
      confidence: "prefix",
      modelsEndpoint: `${r.baseUrl}/models`,
    })
  );
  if (hits.length > 0) return hits;
  // Unknown prefix → generic OpenAI-compatible candidate (spec: sk-... →
  // OpenAI/DeepSeek/OpenAI-compatible). Try OpenAI first, then generic.
  return [
    {
      providerId: "openai-compatible",
      providerName: "OpenAI-compatible",
      baseUrl: "https://api.openai.com/v1",
      kind: "api_key",
      confidence: "unknown",
      modelsEndpoint: "https://api.openai.com/v1/models",
    },
  ];
}

export interface ProbeResult {
  ok: boolean;
  status: number;
  modelIds: string[];
  resolved: KeyDetection | null;
  error?: string;
}

/**
 * Live `GET /v1/models` probe for each candidate. First candidate that
 * authenticates wins (spec §3.2 step 1: "confirmed by a live probe").
 */
export async function probeModels(candidates: KeyDetection[], apiKey: string, timeoutMs = 12_000): Promise<ProbeResult> {
  for (const cand of candidates) {
    const url = cand.modelsEndpoint || `${cand.baseUrl}/models`;
    try {
      const res = await fetch(url, {
        headers: { Authorization: `Bearer ${apiKey}` },
        signal: AbortSignal.timeout(timeoutMs),
      });
      if (res.ok) {
        const data = (await res.json()) as { data?: { id?: string }[] };
        const ids = Array.isArray(data.data) ? data.data.map((m) => String(m.id)).filter(Boolean) : [];
        return { ok: true, status: res.status, modelIds: ids, resolved: { ...cand, confidence: "probe" } };
      }
      // Gemini uses x-goog-api-key style but accepts Bearer too on the OpenAI
      // compat surface; if 401/403 try the header variant once.
      if (res.status === 401 || res.status === 403) {
        const retry = await fetch(url, {
          headers: { "x-goog-api-key": apiKey, "x-api-key": apiKey, Authorization: `Bearer ${apiKey}` },
          signal: AbortSignal.timeout(timeoutMs),
        });
        if (retry.ok) {
          const data = (await retry.json()) as { data?: { id?: string }[] };
          const ids = Array.isArray(data.data) ? data.data.map((m) => String(m.id)).filter(Boolean) : [];
          return { ok: true, status: retry.status, modelIds: ids, resolved: { ...cand, confidence: "probe" } };
        }
      }
    } catch (err) {
      // network error — try next candidate
      void err;
    }
  }
  return {
    ok: false,
    status: 0,
    modelIds: [],
    resolved: candidates[0] ?? null,
    error: "No provider accepted this key (live /v1/models probe failed).",
  };
}

export async function detectAndProbe(apiKey: string): Promise<ProbeResult> {
  const key = apiKey.trim();
  if (key.length < 8) {
    return { ok: false, status: 0, modelIds: [], resolved: null, error: "Key is too short." };
  }
  return probeModels(detectKeyCandidates(key), key);
}
