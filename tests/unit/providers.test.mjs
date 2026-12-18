/**
 * Unit tests — provider system (spec §3): vault, detection, catalog, local scan.
 */
import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";

const tmp = fs.mkdtempSync(path.join(os.tmpdir(), "openmomo-prov-"));
process.env.OPENMOMO_DATA_DIR = tmp;

const { initStore, loadState } = await import("../../src/core/storage/state-store.ts");
const { sealSecret, openSecret, hasSecret, deleteSecret } = await import("../../src/core/providers/vault.ts");
const { detectKeyCandidates } = await import("../../src/core/providers/detect.ts");
const { sortModelsFreeFirst, saveProviderModels, listProviderModels, listAllModels, isFreeModel } = await import(
  "../../src/core/providers/models.ts"
);
const { scanLocalServers, probeCustomLocalServer } = await import("../../src/core/providers/local.ts");
const { upsertProvider, deleteProvider, listProviders, modelsForPicker } = await import(
  "../../src/core/providers/provider-manager.ts"
);

initStore();

test("vault seals and stores secrets in the encrypted vault (0600 key)", () => {
  const sealed = sealSecret("sk-test-value-123", "vault:unit-test");
  assert.ok(sealed.ref);
  assert.equal(hasSecret(sealed.ref), true);
  const keyPath = path.join(tmp, "vault.key");
  const mode = fs.statSync(keyPath).mode & 0o777;
  assert.equal(mode, 0o600, "vault key must be 0600");
  const roundTrip = openSecret(sealed.ref);
  assert.equal(roundTrip, "sk-test-value-123");
  deleteSecret(sealed.ref);
  assert.equal(hasSecret(sealed.ref), false);
});

test("detectKeyCandidates recognizes key prefixes without network calls", () => {
  assert.equal(detectKeyCandidates("sk-ant-abc123")[0]?.providerId, "anthropic");
  assert.equal(detectKeyCandidates("sk-proj-abcdef123")[0]?.providerId, "openai");
  assert.equal(detectKeyCandidates("sk-or-v1-abcdef123")[0]?.providerId, "openrouter");
  assert.equal(detectKeyCandidates("AIzaSy" + "A".repeat(30))[0]?.providerId, "gemini");
  assert.equal(detectKeyCandidates("gsk_FakeGroqKey")[0]?.providerId, "groq");
  assert.equal(detectKeyCandidates("sk-" + "a".repeat(24))[0]?.providerId, "deepseek");
  assert.equal(detectKeyCandidates("xai-abcdef")[0]?.providerId, "xai");
  const unknown = detectKeyCandidates("totally-unknown-format");
  assert.equal(unknown.length, 1, "custom fallback candidate expected");
  assert.equal(unknown[0].providerId, "openai-compatible");
});

test("model catalog sorts FREE models first (spec §3)", () => {
  const models = [
    { id: "gpt-4", label: "GPT-4", isFree: false, source: "api-key-hosted" },
    { id: "llama-3-70b", label: "Llama 3 70B", isFree: true, source: "free-tier-hosted" },
    { id: "grok-beta", label: "Grok", isFree: false, source: "api-key-hosted" },
    { id: "free-mini", label: "Free Mini", isFree: true, source: "free-tier-hosted" },
  ];
  const sorted = sortModelsFreeFirst(models);
  assert.equal(sorted[0].isFree, true);
  assert.equal(sorted[1].isFree, true);
  assert.equal(sorted.filter((m) => m.isFree).length, 2);
  assert.equal(isFreeModel({ id: "llama-3-70b:free", owned_by: "meta" }), true);
});

test("provider model persistence + picker (FREE-first ordering)", () => {
  saveProviderModels("prov-1", [
    { providerId: "prov-1", id: "paid-1", modelId: "paid-1", label: "Paid One", isFree: false, source: "api-key-hosted", fetchedAt: Date.now() },
    { providerId: "prov-1", id: "free-1", modelId: "free-1", label: "Free One", isFree: true, source: "free-tier-hosted", fetchedAt: Date.now() },
  ]);
  const listed = listProviderModels("prov-1");
  assert.equal(listed.length, 2);
  const picker = modelsForPicker("prov-1");
  assert.equal(picker[0].isFree, true, "picker must show FREE models first");
  const all = listAllModels();
  assert.ok(all.length >= 2);
});

test("local model scan reports Ollama / LM Studio / llama.cpp state", async () => {
  const servers = await scanLocalServers();
  assert.ok(Array.isArray(servers));
  assert.ok(servers.length >= 3, "three local server types expected");
  assert.ok(servers.every((s) => ["ollama", "lmstudio", "llamacpp"].includes(s.kind)));
});

test("probeCustomLocalServer reports unreachable endpoints as offline", async () => {
  const status = await probeCustomLocalServer("http://127.0.0.1:9");
  assert.equal(status.reachable, false);
});

test("provider upsert / list / delete cycle", () => {
  const added = upsertProvider({
    id: "p-test",
    kind: "api_key",
    name: "Test Provider",
    baseUrl: "http://127.0.0.1:9/v1",
    defaultModel: undefined,
    keyRef: "provider:p-test",
    createdAt: new Date().toISOString(),
  });
  assert.equal(added.id, "p-test");
  assert.ok(listProviders().some((p) => p.id === "p-test"));
  deleteProvider("p-test");
  assert.ok(!listProviders().some((p) => p.id === "p-test"));
});

test("loadState returns a complete default state shape", () => {
  const state = loadState();
  assert.ok(state.companion);
  assert.ok(Array.isArray(state.threads));
  assert.ok(Array.isArray(state.pendingApprovals));
  assert.ok(state.settings);
  // required spec knobs exist
  assert.equal(typeof state.settings.storageBudgetMb, "number");
  assert.equal(typeof state.settings.autoCompact, "boolean");
  assert.equal(typeof state.settings.mobileShellEnabled, "boolean");
});
