#!/usr/bin/env node
/**
 * Portable static-export build launcher (no cross-env dependency).
 * Sets NEXT_OUTPUT=export and runs `next build`, producing the `out/`
 * directory consumed by Capacitor (Android) and static hosting.
 *
 * The Android runtime talks to the in-process Capacitor bridge
 * (src/core/mobile), not the HTTP API layer — so the `/api` route tree and
 * the server middleware are temporarily excluded from the export build and
 * restored afterwards (static export cannot emit dynamic route handlers).
 */
import { spawnSync } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const nextBin = path.join(root, "node_modules", ".bin", process.platform === "win32" ? "next.cmd" : "next");

const stashes = [
  { from: path.join(root, "src", "app", "api"), to: path.join(root, "src", "app", "_api_stashed") },
  { from: path.join(root, "src", "middleware.ts"), to: path.join(root, "src", "_middleware.stashed.ts") },
];

// Stash server-only files.
for (const s of stashes) {
  if (fs.existsSync(s.from)) fs.renameSync(s.from, s.to);
}

let status = 1;
try {
  const res = spawnSync(nextBin, ["build"], {
    cwd: root,
    stdio: "inherit",
    env: { ...process.env, NEXT_OUTPUT: "export" },
    shell: process.platform === "win32",
  });
  status = res.status ?? 1;
} finally {
  // Always restore.
  for (const s of stashes) {
    if (fs.existsSync(s.to)) fs.renameSync(s.to, s.from);
  }
}

process.exit(status);
