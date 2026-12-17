/**
 * Local model auto-detection (spec §3.3).
 * Desktop: probe Ollama (127.0.0.1:11434), LM Studio (127.0.0.1:1234) and
 * llama.cpp server (127.0.0.1:8080) on loopback and list installed models.
 */
import type { LocalServerStatus } from "@/lib/types";

const WELL_KNOWN: { id: string; name: string; baseUrl: string; kind: LocalServerStatus["kind"] }[] = [
  { id: "ollama", name: "Ollama", baseUrl: "http://127.0.0.1:11434", kind: "ollama" },
  { id: "lmstudio", name: "LM Studio", baseUrl: "http://127.0.0.1:1234", kind: "lmstudio" },
  { id: "llamacpp", name: "llama.cpp server", baseUrl: "http://127.0.0.1:8080", kind: "llamacpp" },
];

async function probe(baseUrl: string, path: string, timeoutMs = 1500): Promise<unknown | null> {
  try {
    const res = await fetch(`${baseUrl}${path}`, { signal: AbortSignal.timeout(timeoutMs) });
    if (!res.ok) return null;
    return await res.json();
  } catch {
    return null;
  }
}

export async function scanLocalServers(): Promise<LocalServerStatus[]> {
  const results: LocalServerStatus[] = [];
  for (const well of WELL_KNOWN) {
    if (well.kind === "ollama") {
      const data = (await probe(well.baseUrl, "/api/tags")) as { models?: { name: string; size?: number }[] } | null;
      const reachable = data !== null;
      results.push({
        id: well.id,
        name: well.name,
        baseUrl: well.baseUrl,
        reachable,
        kind: well.kind,
        models: reachable
          ? (data.models || []).map((m) => ({ id: m.name, name: m.name, sizeBytes: m.size }))
          : [],
      });
    } else {
      const data = (await probe(well.baseUrl, "/v1/models")) as { data?: { id: string }[] } | null;
      const reachable = data !== null;
      results.push({
        id: well.id,
        name: well.name,
        baseUrl: well.baseUrl,
        reachable,
        kind: well.kind,
        models: reachable ? (data.data || []).map((m) => ({ id: m.id, name: m.id })) : [],
      });
    }
  }
  return results;
}

export async function probeCustomLocalServer(baseUrl: string): Promise<LocalServerStatus> {
  const data = (await probe(baseUrl, "/v1/models", 2500)) as { data?: { id: string }[] } | null;
  return {
    id: "custom-local",
    name: "Custom local server",
    baseUrl,
    reachable: data !== null,
    kind: "custom",
    models: data ? (data.data || []).map((m) => ({ id: m.id, name: m.id })) : [],
  };
}
