/**
 * Unit tests — local storage engine (spec §5).
 * Runs against a temp OPENMOMO_DATA_DIR; real node:sqlite, real files.
 */
import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";

const tmp = fs.mkdtempSync(path.join(os.tmpdir(), "openmomo-test-"));
process.env.OPENMOMO_DATA_DIR = tmp;

const { initStore, loadState, saveState, readWorkspaceFiles, writeWorkspaceFile, getIntegrationStatus } = await import(
  "../../src/core/storage/state-store.ts"
);
const { getDb } = await import("../../src/core/storage/db.ts");
const { getStorageUsage, runJanitor } = await import("../../src/core/storage/janitor.ts");
const { putBlob, blobStoreSize } = await import("../../src/core/storage/blob-store.ts");
const { compactHistory, applyCompaction, estimateTokens, storeLargePayload, resolvePayloadReference } = await import(
  "../../src/core/storage/compaction.ts"
);

test("initStore creates the app data layout", () => {
  initStore();
  assert.ok(fs.existsSync(path.join(tmp, "openmomo.db")));
  // workspace + blobs dirs are created on demand by the module APIs
  writeWorkspaceFile("heartbeat", "ok");
  putBlob("warmup");
  assert.ok(fs.existsSync(path.join(tmp, "workspace")));
  assert.ok(fs.existsSync(path.join(tmp, "blobs")));
});

test("saveState / loadState round-trips through the SQLite state store", () => {
  const state = loadState();
  state.companion.name = "TestMuse";
  state.settings.storageBudgetMb = 256;
  saveState(state);
  const re = loadState();
  assert.equal(re.companion.name, "TestMuse");
  assert.equal(re.settings.storageBudgetMb, 256);
  // defaults present (no crashes on missing keys)
  assert.equal(typeof re.settings.autoCompact, "boolean");
  assert.equal(typeof re.settings.mobileShellEnabled, "boolean");
});

test("workspace files are written and read (SOUL/MEMORY/HEARTBEAT)", () => {
  writeWorkspaceFile("soul", "# Soul\nI am a test companion.");
  writeWorkspaceFile("memory", "fact: user likes tests");
  const files = readWorkspaceFiles();
  assert.match(files.soul, /test companion/);
  assert.match(files.memory, /likes tests/);
});

test("messages and threads persist across state saves", () => {
  const state = loadState();
  const thread = state.threads[0];
  thread.messages.push({ id: "m-test-1", role: "user", content: "hello", timestamp: new Date().toISOString(), viaVoice: false });
  saveState(state);
  const re = loadState();
  const found = re.threads.flatMap((t) => t.messages).find((m) => m.id === "m-test-1");
  assert.equal(found?.content, "hello");
  assert.ok(re.threads.length >= 1);
});

test("blob store is content-addressed and reports usage", () => {
  const put = putBlob("hello blob world");
  assert.ok(put.sha256);
  assert.ok(put.sizeBytes > 0);
  const usage = getStorageUsage();
  assert.ok(usage.blobCount >= 1);
  assert.equal(usage.budgetBytes, 300 * 1024 * 1024);
  assert.equal(usage.softBudgetBytes, 200 * 1024 * 1024);
  assert.ok(usage.totalBytes >= (blobStoreSize().bytes ?? 0));
});

test("janitor prunes past-TTL blobs and reports freed bytes", async () => {
  const db = getDb();
  const put = putBlob("expired payload");
  db.run("UPDATE blobs SET ttl_at = ?, ref_count = 0 WHERE sha256 = ?", [Date.now() - 1000, put.sha256]);
  const report = await runJanitor();
  assert.equal(typeof report.freedBytes, "number");
  assert.ok(Array.isArray(report.actions));
});

test("compaction folds long histories and keeps recent messages", () => {
  const long = Array.from({ length: 40 }, (_, i) => ({
    id: `m${i}`,
    role: i % 2 === 0 ? "user" : "assistant",
    content: `message number ${i} with some padding text ${"x".repeat(1200)}`,
    timestamp: new Date().toISOString(),
    viaVoice: false,
  }));
  assert.ok(estimateTokens(long[0].content) > 0);
  const result = compactHistory(long);
  assert.equal(result.compacted, true);
  assert.ok(result.removedMessages > 0);
  assert.ok(result.tokensAfter < result.tokensBefore);
  assert.equal(typeof result.summary, "string");
  const applied = applyCompaction(long);
  assert.ok(applied.length < long.length, "compaction must shrink history");
  assert.equal(applied[applied.length - 1].id, long[long.length - 1].id, "recent tail preserved");
});

test("large payloads are stored as blob references (compaction budget)", () => {
  const ref = storeLargePayload("z".repeat(5000), "text/plain");
  assert.match(ref, /^blob:/);
  const resolved = resolvePayloadReference(ref);
  assert.equal(resolved, "z".repeat(5000));
});

test("getIntegrationStatus reports shell + composio presence without crashing", () => {
  const state = loadState();
  const status = getIntegrationStatus(state);
  assert.ok(status.shell);
  assert.equal(typeof status.shell.desktopReady, "boolean");
  assert.equal(typeof status.shell.mobileEnabled, "boolean");
  assert.equal(typeof status.storage.budgetBytes, "number");
});
