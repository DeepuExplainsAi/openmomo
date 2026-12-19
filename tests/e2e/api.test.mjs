/**
 * End-to-end API tests (spec §7 Phase 7).
 * Boots the production server (`next start`) with an isolated OPENMOMO_DATA_DIR
 * and exercises the full local-first API surface + security middleware.
 *
 * Requires a server build: run `pnpm build` before `pnpm test:e2e`.
 */
import test, { before, after } from "node:test";
import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import net from "node:net";

const root = path.resolve(path.dirname(new URL(import.meta.url).pathname), "..", "..");
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), "openmomo-e2e-"));

let server = null;
let base = "";

function getFreePort() {
  return new Promise((resolve, reject) => {
    const srv = net.createServer();
    srv.unref();
    srv.on("error", reject);
    srv.listen(0, "127.0.0.1", () => {
      const { port } = srv.address();
      srv.close(() => resolve(port));
    });
  });
}

async function waitForServer(url, timeoutMs = 60_000) {
  const deadline = Date.now() + timeoutMs;
  while (Date.now() < deadline) {
    try {
      const res = await fetch(url);
      if (res.status > 0) return;
    } catch {
      /* not up yet */
    }
    await new Promise((r) => setTimeout(r, 400));
  }
  throw new Error(`Server did not start at ${url}`);
}

before(async () => {
  assert.ok(fs.existsSync(path.join(root, ".next")), "run `pnpm build` before `pnpm test:e2e`");
  const port = await getFreePort();
  base = `http://127.0.0.1:${port}`;
  server = spawn(
    process.execPath,
    [path.join(root, "node_modules", "next", "dist", "bin", "next"), "start", "--hostname", "127.0.0.1", "--port", String(port)],
    {
      cwd: root,
      env: { ...process.env, NODE_ENV: "production", OPENMOMO_DATA_DIR: tmp, OPENMOMO_DESKTOP: "1" },
      stdio: "ignore",
    }
  );
  await waitForServer(`${base}/api/state`);
});

after(() => {
  if (server) server.kill("SIGTERM");
});

test("GET /api/state returns state, workspace and integrations", async () => {
  const res = await fetch(`${base}/api/state`);
  assert.equal(res.status, 200);
  const data = await res.json();
  assert.ok(data.state?.companion);
  assert.ok(data.state?.settings);
  assert.ok(data.workspace);
  assert.ok(data.integrations?.shell);
  assert.equal(typeof data.integrations.shell.desktopReady, "boolean");
});

test("settings save/get round-trips (companion + settings)", async () => {
  const save = await fetch(`${base}/api/settings`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ companion: { name: "E2EMuse" }, settings: { storageBudgetMb: 222 } }),
  });
  assert.equal(save.status, 200);
  const get = await fetch(`${base}/api/settings`);
  const data = await get.json();
  assert.equal(data.companion.name, "E2EMuse");
  assert.equal(data.settings.storageBudgetMb, 222);
});

test("workspace files persist via /api/workspace", async () => {
  const write = await fetch(`${base}/api/workspace`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ kind: "memory", content: "e2e fact: workspace write works" }),
  });
  assert.equal(write.status, 200);
  const read = await fetch(`${base}/api/workspace`);
  const data = await read.json();
  assert.match(data.workspace.memory, /e2e fact/);
});

test("local shell executes safe commands and gates destructive ones", async () => {
  const safe = await fetch(`${base}/api/shell`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ command: "echo e2e-shell-ok" }),
  });
  assert.equal(safe.status, 200);
  const safeData = await safe.json();
  assert.match(safeData.output, /e2e-shell-ok/);
  assert.equal(safeData.exitCode, 0);

  const destructive = await fetch(`${base}/api/shell`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ command: "rm -rf /tmp/openmomo-e2e-victim" }),
  });
  assert.equal(destructive.status, 200);
  const destData = await destructive.json();
  // Destructive commands require an approval card (spec §2).
  assert.ok(destData.requiresApproval || destData.approval || destData.status === "approval_required", JSON.stringify(destData));

  if (destData.approval?.id || destData.approvalId) {
    const id = destData.approval?.id || destData.approvalId;
    const deny = await fetch(`${base}/api/approvals`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ approvalId: id, decision: "deny" }),
    });
    assert.equal(deny.status, 200);
    const denyData = await deny.json();
    assert.ok(denyData.ok);
  }
});

test("chat streams SSE and reports structured errors without a provider", async () => {
  const res = await fetch(`${base}/api/chat`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ threadId: "e2e-thread", content: "hello from e2e" }),
  });
  assert.equal(res.status, 200);
  assert.match(res.headers.get("content-type") || "", /text\/event-stream/);
  const text = await res.text();
  assert.match(text, /data: \{/);
  const events = text
    .split("\n")
    .filter((l) => l.startsWith("data: "))
    .map((l) => JSON.parse(l.slice(6)));
  assert.ok(events.length >= 1);
  const last = events[events.length - 1];
  assert.ok(["done", "error"].includes(last.type), `terminal event, got ${last.type}`);
  if (last.type === "error") assert.ok(last.error, "structured error message");
});

test("providers: detect/save/get without live network calls", async () => {
  const get = await fetch(`${base}/api/providers`);
  assert.equal(get.status, 200);
  const data = await get.json();
  assert.ok(Array.isArray(data.providers));
  assert.ok(Array.isArray(data.models), "FREE-first model catalog");

  // Unknown key prefix + no explicit provider: rejected before any network call.
  const detect = await fetch(`${base}/api/providers`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ action: "detect", apiKey: "not-a-known-prefix-e2e-key" }),
  });
  assert.equal(detect.status, 400);
  assert.match((await detect.json()).error, /provider/i);

  const bad = await fetch(`${base}/api/providers`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ action: "detect", provider: "Nope", apiKey: "sk-or-v1-e2e-not-a-real-key" }),
  });
  assert.equal(bad.status, 400);
});
  assert.equal(detect.status, 200);
  const detectData = await detect.json();
  assert.equal(typeof detectData.ok, "boolean");
  assert.ok(Array.isArray(detectData.models));
  // Offline detection must still resolve the provider from the key prefix.
  assert.equal(detectData.detection?.providerId, "openrouter");
});

test("janitor usage + sweep endpoints", async () => {
  const usage = await fetch(`${base}/api/janitor`);
  assert.equal(usage.status, 200);
  const usageData = await usage.json();
  assert.equal(typeof usageData.usage.totalBytes, "number");
  assert.equal(usageData.usage.budgetBytes, 300 * 1024 * 1024);

  const sweep = await fetch(`${base}/api/janitor`, { method: "POST" });
  assert.equal(sweep.status, 200);
  const sweepData = await sweep.json();
  assert.equal(typeof sweepData.report.freedBytes, "number");
});

test("voice endpoints degrade gracefully without engines (no fake output)", async () => {
  const packs = await fetch(`${base}/api/voice/packs`);
  assert.equal(packs.status, 200);
  const packsData = await packs.json();
  assert.ok(Array.isArray(packsData.packs ?? packsData));

  const tts = await fetch(`${base}/api/voice/tts`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ text: "hello", voiceId: "amy" }),
  });
  // Without an installed engine: clean JSON error (409) — never a fake WAV.
  assert.ok([200, 409].includes(tts.status));
  if (tts.status === 409) {
    const err = await tts.json();
    assert.ok(err.error);
  }
});

test("security middleware blocks cross-origin browser requests", async () => {
  const res = await fetch(`${base}/api/settings`, {
    method: "POST",
    headers: { "Content-Type": "application/json", Origin: "https://evil.example" },
    body: JSON.stringify({}),
  });
  assert.equal(res.status, 403, "cross-site origin must be rejected");
});

test("storage knobs + local models endpoints respond", async () => {
  const local = await fetch(`${base}/api/local-models`);
  assert.equal(local.status, 200);
  const localData = await local.json();
  assert.ok(Array.isArray(localData.servers));
  assert.ok(localData.servers.length >= 3, "Ollama / LM Studio / llama.cpp slots");
});
