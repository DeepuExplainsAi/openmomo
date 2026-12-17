#!/usr/bin/env node
/**
 * Desktop build orchestrator (spec §3.1):
 *   1. Next.js standalone server build (self-contained server/server.js)
 *   2. Stage build/electron-app/ = { package.json, electron/, server/, node_modules/ }
 *      (node_modules via `pnpm deploy --prod` — flat, prod-only)
 *   3. electron-builder → dist/ (.exe / .dmg / .AppImage per current OS)
 *
 * Usage: node scripts/build-desktop.mjs [--skip-build] [--target win|mac|linux]
 */
import { spawnSync } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const skipBuild = process.argv.includes("--skip-build");
const targetArg = process.argv.includes("--target")
  ? process.argv[process.argv.indexOf("--target") + 1]
  : process.platform === "win32"
    ? "win"
    : process.platform === "darwin"
      ? "mac"
      : "linux";

function run(cmd, args, opts = {}) {
  const res = spawnSync(cmd, args, { cwd: root, stdio: "inherit", shell: process.platform === "win32", ...opts });
  if ((res.status ?? 1) !== 0) {
    console.error(`[build-desktop] FAILED: ${cmd} ${args.join(" ")}`);
    process.exit(res.status ?? 1);
  }
}

const pnpm = process.platform === "win32" ? "pnpm.cmd" : "pnpm";
const stage = path.join(root, "build", "electron-app");

// 1. Standalone server build.
if (!skipBuild) {
  console.log("[build-desktop] building standalone Next.js server…");
  run(process.execPath, [path.join(root, "node_modules", "next", "dist", "bin", "next"), "build"], {
    env: { ...process.env, NEXT_STANDALONE: "1" },
  });
}

// 2. Stage the app directory.
console.log("[build-desktop] staging build/electron-app…");
fs.rmSync(stage, { recursive: true, force: true });
fs.mkdirSync(stage, { recursive: true });

const standalone = path.join(root, ".next", "standalone");
if (!fs.existsSync(path.join(standalone, "server.js"))) {
  console.error("[build-desktop] .next/standalone/server.js missing — was NEXT_STANDALONE=1 used?");
  process.exit(1);
}
fs.cpSync(standalone, path.join(stage, "server"), { recursive: true });
fs.cpSync(path.join(root, ".next", "static"), path.join(stage, "server", ".next", "static"), { recursive: true });
if (fs.existsSync(path.join(root, "public"))) {
  fs.cpSync(path.join(root, "public"), path.join(stage, "server", "public"), { recursive: true });
}
fs.cpSync(path.join(root, "electron"), path.join(stage, "electron"), { recursive: true });
fs.copyFileSync(path.join(root, "native-runtime.lock.json"), path.join(stage, "server", "native-runtime.lock.json"));

// Prod-only node_modules: install with copy node-linker (flat, no symlinks —
// required for electron-builder packaging and asar integrity).
console.log("[build-desktop] installing production node_modules…");
const deployDir = path.join(root, "build", "deploy");
fs.rmSync(deployDir, { recursive: true, force: true });
fs.mkdirSync(deployDir, { recursive: true });
fs.copyFileSync(path.join(root, "package.json"), path.join(deployDir, "package.json"));
if (fs.existsSync(path.join(root, "pnpm-lock.yaml"))) {
  fs.copyFileSync(path.join(root, "pnpm-lock.yaml"), path.join(deployDir, "pnpm-lock.yaml"));
}
// pnpm 12 reads settings from pnpm-workspace.yaml (no --config.* flags); hoisted = flat, no symlinks.
fs.writeFileSync(
  path.join(deployDir, "pnpm-workspace.yaml"),
  fs.readFileSync(path.join(root, "pnpm-workspace.yaml"), "utf8") + "nodeLinker: hoisted\n",
);
run(pnpm, ["install", "--prod"], { cwd: deployDir });
fs.cpSync(path.join(deployDir, "node_modules"), path.join(stage, "node_modules"), {
  recursive: true,
  dereference: true,
});
// Staged package.json: Electron entry point + build metadata for electron-builder.
const stagedPkg = JSON.parse(fs.readFileSync(path.join(deployDir, "package.json"), "utf8"));
stagedPkg.main = "electron/main.cjs";
stagedPkg.description = stagedPkg.description || "Local-first personal companion OS";
fs.writeFileSync(path.join(stage, "package.json"), JSON.stringify(stagedPkg, null, 2));

// 3. Package with electron-builder.
console.log(`[build-desktop] packaging target: ${targetArg}`);
run("node", [path.join(root, "node_modules", "electron-builder", "cli.js"), `--${targetArg}`, "--config", path.join(root, "electron-builder.yml"), "--publish", "never"]);
console.log("[build-desktop] done → dist/");
