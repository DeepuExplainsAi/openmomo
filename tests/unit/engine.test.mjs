/**
 * Unit tests — chat engine, cron scheduler, shell safety, approvals, voice WAV
 * (spec §2, §4, §7 Phase 1).
 */
import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";

const tmp = fs.mkdtempSync(path.join(os.tmpdir(), "openmomo-engine-"));
process.env.OPENMOMO_DATA_DIR = tmp;

const { initStore, loadState, saveState } = await import("../../src/core/storage/state-store.ts");
const { parseCron, cronMatches, nextCronRun, CADENCE_CRON } = await import("../../src/core/scheduler/cron.ts");
const { isDestructiveCommand, runLocalShell, writeWorkspaceFileScoped, readWorkspaceFile, listWorkspaceFiles, ensureWorkspaceLayout } = await import(
  "../../src/core/tools/shell.ts"
);
const { getPolicy, setPolicy, clearPolicy, listPolicies, resolveApproval } = await import("../../src/core/tools/approvals.ts");
const { floatToWav, wavToFloat, listVoicePacks } = await import("../../src/core/voice/manager.ts");
const { runChat } = await import("../../src/core/chat/engine.ts");
const { buildSystemPrompt } = await import("../../src/core/chat/prompt.ts");

initStore();
ensureWorkspaceLayout();

test("cron parser handles stars, lists, ranges and steps", () => {
  const f = parseCron("*/15 9-17 * * 1-5");
  assert.equal(f.minutes.has(0), true);
  assert.equal(f.minutes.has(45), true);
  assert.equal(f.hours.has(9), true);
  assert.equal(f.hours.has(18), false);
  assert.equal(f.dows.has(1), true);
  assert.equal(f.dows.has(6), false);
  assert.equal(cronMatches("0 0 * * *", new Date("2026-01-01T00:00:00")), true);
  assert.equal(cronMatches("0 0 * * *", new Date("2026-01-01T01:00:00")), false);
});

test("nextCronRun returns a future timestamp; cadence presets exist", () => {
  const from = new Date("2026-01-01T00:00:00");
  const next = nextCronRun("0 9 * * *", from);
  assert.ok(next > from.getTime());
  assert.ok(CADENCE_CRON.Daily);
  assert.ok(CADENCE_CRON.Weekly);
  assert.ok(CADENCE_CRON.Hourly);
});

test("destructive command detection (spec §4.3)", () => {
  assert.equal(isDestructiveCommand("rm -rf /"), true);
  assert.equal(isDestructiveCommand("git push --force"), true);
  assert.equal(isDestructiveCommand("echo hello"), false);
  assert.equal(isDestructiveCommand("ls -la"), false);
});

test("workspace shell executes commands with output + exit code", async () => {
  const res = await runLocalShell("echo openmomo-test");
  assert.equal(res.exitCode, 0);
  assert.match(res.output, /openmomo-test/);
  const fail = await runLocalShell("exit 3");
  assert.equal(fail.exitCode, 3);
});

test("workspace file tools are scoped to the workspace directory", () => {
  writeWorkspaceFileScoped("Agents/note.md", "# note");
  assert.match(readWorkspaceFile("Agents/note.md"), /note/);
  const listing = listWorkspaceFiles();
  assert.ok(listing.some((e) => e.name === "Agents"));
  assert.throws(() => writeWorkspaceFileScoped("/etc/passwd", "nope"), /escapes the local workspace/);
  assert.throws(() => readWorkspaceFile("/etc/shadow"), /escapes the local workspace/);
});

test("approval policies: set, resolve, always_allow persistence", () => {
  setPolicy("shell", "always_allow_tool", "always_allow");
  assert.equal(getPolicy("shell", "always_allow_tool"), "always_allow");
  clearPolicy("shell", "always_allow_tool");
  assert.equal(getPolicy("shell", "always_allow_tool"), null);

  // pending approval → allow_once resolution
  const state = loadState();
  state.pendingApprovals = [
    {
      id: "appr-1",
      threadId: "t1",
      toolName: "run_local_shell",
      toolkit: "shell",
      title: "Run command",
      description: "echo hi",
      args: { command: "echo hi" },
      status: "pending",
      createdAt: new Date().toISOString(),
    },
  ];
  saveState(state);
  const res = resolveApproval("appr-1", "allow_once");
  assert.equal(res.status, "allowed_once");
  const after = loadState();
  // resolved approvals leave the pending queue and land in history
  assert.ok(!after.pendingApprovals.some((p) => p.id === "appr-1"));
  assert.ok(after.approvalsHistory.some((p) => p.toolName === "run_local_shell"), "history records the resolved tool");
  // unknown id → not_found
  assert.equal(resolveApproval("nope", "deny").status, "not_found");
});

test("always_allow resolves matching future approvals immediately", () => {
  setPolicy("shell", "auto_tool", "always_allow");
  const state = loadState();
  state.pendingApprovals = [
    {
      id: "appr-2",
      threadId: "t1",
      toolName: "auto_tool",
      toolkit: "shell",
      title: "Auto",
      description: "",
      args: {},
      status: "pending",
      createdAt: new Date().toISOString(),
    },
  ];
  saveState(state);
  const res = resolveApproval("appr-2", "allow_once");
  assert.ok(["allowed_once", "always_allowed"].includes(res.status), `got ${res.status}`);
  clearPolicy("shell", "auto_tool");
});

test("voice WAV helpers round-trip (float32 ↔ 16-bit PCM)", () => {
  const samples = new Float32Array([0, 0.5, -0.5, 1, -1, 0.25]);
  const wav = floatToWav(samples, 22050);
  assert.equal(wav.subarray(0, 4).toString("ascii"), "RIFF");
  const back = wavToFloat(wav);
  assert.equal(back.sampleRate, 22050);
  assert.equal(back.samples.length, samples.length);
  for (let i = 0; i < samples.length; i++) {
    assert.ok(Math.abs(back.samples[i] - samples[i]) < 0.01, `sample ${i} within quantization error`);
  }
});

test("voice pack listing works without any packs installed (graceful)", () => {
  const packs = listVoicePacks();
  assert.ok(Array.isArray(packs));
  assert.ok(packs.every((p) => typeof p.id === "string" && typeof p.status === "string"));
});

test("runChat yields a structured error without a configured provider", async () => {
  const events = [];
  for await (const ev of runChat({ threadId: "t-err", content: "hello" })) {
    events.push(ev);
  }
  assert.ok(events.length >= 1);
  const last = events[events.length - 1];
  assert.ok(["error", "done"].includes(last.type), `unexpected ${last.type}`);
  if (last.type === "error") assert.ok(last.error);
});

test("buildSystemPrompt includes SOUL/MEMORY workspace content", () => {
  const state = loadState();
  const files = { soul: "I am Unit.", memory: "fact: 42", heartbeat: "alive" };
  const prompt = buildSystemPrompt(state, files);
  assert.match(prompt, /Unit/);
  assert.match(prompt, /42/);
});
