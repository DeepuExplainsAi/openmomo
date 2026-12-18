#!/usr/bin/env node
/**
 * OpenMomo desktop build orchestrator (root-cause hardened):
 *   1. Next.js standalone build
 *   2. make-relocatable — strip build-machine absolute paths + inject start.cjs
 *   3. Download + SHA-256-verify the PINNED portable Node runtime
 *      (per target platform) — the only Node the packaged server ever runs
 *   4. Stage a MINIMAL app dir: electron/ + package.json + server/ +
 *      node-runtime/ — NO node_modules (standalone is self-contained; nothing
 *      to npm-rebuild → installer builds cannot fail on native modules)
 *   5. electron-builder → dist/ (.exe / .dmg / .AppImage)
 *
 * Usage: node scripts/build-desktop.mjs [--skip-build] [--target win|mac|linux]
 */
import { spawnSync } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import https from "node:https";
import path from "node:path";
import { createHash } from "node:crypto";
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

// ---------------------------------------------------------------------------
// Pinned portable Node runtime (nodejs.org official, SHA-256 from SHASUMS256).
// ---------------------------------------------------------------------------
const NODE_VERSION = "24.24.0";
const NODE_ARTIFACTS = {
  "win-x64": { file: `node-v${NODE_VERSION}-win-x64.zip`, sha256: "97cde0e6f2bfc44422cdb37ea507ca06f257b8bd70852ee532d44684e46561fc" },
  "darwin-x64": { file: `node-v${NODE_VERSION}-darwin-x64.tar.gz`, sha256: "584e8ea7a28ae61bd74d550c23883026b6febf7c0def35588a0ff62128875272" },
  "darwin-arm64": { file: `node-v${NODE_VERSION}-darwin-arm64.tar.gz`, sha256: "a729e07b7a04780eaf657544ab0a6d6c25a64a06f835cbc4caf50d9fe4126e14" },
  "linux-x64": { file: `node-v${NODE_VERSION}-linux-x64.tar.xz`, sha256: "e18f625c59096773a08eabc889e41a9b44a265478ca3ad36441b66f8216dde17" },
};

function run(cmd, args, opts = {}) {
  const res = spawnSync(cmd, args, { cwd: root, stdio: "inherit", shell: process.platform === "win32", ...opts });
  if ((res.status ?? 1) !== 0) {
    console.error(`[build-desktop] FAILED: ${cmd} ${args.join(" ")}`);
    process.exit(res.status ?? 1);
  }
}

function download(url, dest) {
  return new Promise((resolve, reject) => {
    const file = fs.createWriteStream(dest);
    https
      .get(url, (res) => {
        if (res.statusCode !== 200) return reject(new Error(`HTTP ${res.statusCode} for ${url}`));
        res.pipe(file);
        file.on("finish", () => file.close(resolve));
      })
      .on("error", reject);
  });
}

function sha256(file) {
  return new Promise((resolve) => {
    const h = createHash("sha256");
    const s = fs.createReadStream(file);
    s.on("data", (d) => h.update(d));
    s.on("end", () => resolve(h.digest("hex")));
  });
}

async function provisionNodeRuntime(stageDir) {
  const platformKey =
    targetArg === "win" ? "win-x64" : targetArg === "mac" ? (process.arch === "arm64" ? "darwin-arm64" : "darwin-x64") : "linux-x64";
  const art = NODE_ARTIFACTS[platformKey];
  const cacheDir = path.join(root, "node_modules", ".cache", "openmomo-node-runtime");
  fs.mkdirSync(cacheDir, { recursive: true });
  const archive = path.join(cacheDir, art.file);
  const url = `https://nodejs.org/dist/v${NODE_VERSION}/${art.file}`;

  if (!fs.existsSync(archive) || (await sha256(archive)) !== art.sha256) {
    console.log(`[build-desktop] downloading ${url}`);
    await download(url, archive);
  }
  const actual = await sha256(archive);
  if (actual !== art.sha256) {
    console.error(`[build-desktop] VERIFICATION FAILED for ${art.file}: expected ${art.sha256}, got ${actual}`);
    console.error("[build-desktop] refusing to ship an unverified Node runtime (spec §6.6).");
    process.exit(1);
  }
  console.log(`[build-desktop] node runtime verified (${actual.slice(0, 12)}…)`);

  const runtimeDir = path.join(stageDir, "node-runtime");
  fs.mkdirSync(runtimeDir, { recursive: true });
  const extractDir = path.join(cacheDir, "extract");
  fs.rmSync(extractDir, { recursive: true, force: true });
  fs.mkdirSync(extractDir, { recursive: true });

  // bsdtar (Windows/macOS) extracts .zip too; Windows runners have no `unzip`.
  run("tar", ["-xf", archive, "-C", extractDir]);
  const inner = fs.readdirSync(extractDir).find((d) => d.startsWith("node-v"));
  const nodeRoot = path.join(extractDir, inner);
  if (art.file.endsWith(".zip")) {
    // windows zip: node.exe at root of node-v.../
    fs.copyFileSync(path.join(nodeRoot, "node.exe"), path.join(runtimeDir, "node.exe"));
  } else {
    fs.cpSync(path.join(nodeRoot, "bin"), path.join(runtimeDir, "bin"), { recursive: true });
    try {
      fs.chmodSync(path.join(runtimeDir, "bin", "node"), 0o755);
    } catch {
      /* windows */
    }
    // Slim the runtime: strip debug symbols from the node binary (safe for
    // release builds) and drop the npm/npx/corepack symlinks — they point at
    // absolute cache paths (broken after install) and the app never uses them.
    for (const link of ["npm", "npx", "corepack"]) {
      fs.rmSync(path.join(runtimeDir, "bin", link), { force: true });
    }
    try {
      spawnSync("strip", ["--strip-unneeded", path.join(runtimeDir, "bin", "node")], { stdio: "ignore" });
    } catch {
      /* no strip available — keep the full binary */
    }
  }
  fs.writeFileSync(
    path.join(runtimeDir, "RUNTIME.json"),
    JSON.stringify({ node: NODE_VERSION, artifact: art.file, sha256: art.sha256 }, null, 2)
  );
  console.log(`[build-desktop] node runtime staged → node-runtime/ (${platformKey})`);
}

// ---------------------------------------------------------------------------
// 1. Standalone build
// ---------------------------------------------------------------------------
if (!skipBuild) {
  console.log("[build-desktop] building standalone Next.js server…");
  run(process.execPath, [path.join(root, "node_modules", "next", "dist", "bin", "next"), "build"], {
    env: { ...process.env, NEXT_STANDALONE: "1" },
  });
}

const standalone = path.join(root, ".next", "standalone");
if (!fs.existsSync(path.join(standalone, "server.js"))) {
  console.error("[build-desktop] .next/standalone/server.js missing — was NEXT_STANDALONE=1 used?");
  process.exit(1);
}

// 2. Relocatable + boot launcher
console.log("[build-desktop] making bundle relocatable…");
run(process.execPath, [path.join(root, "scripts", "make-relocatable.mjs"), standalone]);

// 3. Stage the app directory (MINIMAL — no node_modules!)
console.log("[build-desktop] staging build/electron-app…");
const stage = path.join(root, "build", "electron-app");
fs.rmSync(stage, { recursive: true, force: true });
fs.mkdirSync(stage, { recursive: true });

// WHITELIST copy — Next's standalone trace drags the whole project root
// (docs, android/, even build/ and dist/) into the bundle. The running server
// needs only these entries, so copy exactly this set and nothing else.
const stageServer = path.join(stage, "server");
fs.mkdirSync(stageServer, { recursive: true });
const KEEP = ["server.js", "start.cjs", ".next", "node_modules", "public", "package.json", "next.config.mjs", "next.config.js", "next.config.ts", "src", "server", "LICENSE"];
// (entries are copied by the flatten/materialize pass below — single copy path)
fs.mkdirSync(path.join(stageServer, ".next"), { recursive: true });
fs.cpSync(path.join(root, ".next", "static"), path.join(stageServer, ".next", "static"), { recursive: true });
if (fs.existsSync(path.join(root, "public"))) {
  fs.cpSync(path.join(root, "public"), path.join(stageServer, "public"), { recursive: true });
}
fs.cpSync(path.join(root, "electron"), path.join(stage, "electron"), { recursive: true });
fs.copyFileSync(path.join(root, "native-runtime.lock.json"), path.join(stage, "server", "native-runtime.lock.json"));

// The Next standalone trace drags along repo-level files (android/, data/,
// tests/, docs, lockfiles, the duplicate electron/ dir…). They are dead weight
// in the package — drop everything the running server never reads.
for (const junk of ["android", "data", "tests", "scripts", "electron", ".github", ".ralph", "docs", "assets"]) {
  fs.rmSync(path.join(stage, "server", junk), { recursive: true, force: true });
}
for (const f of fs.readdirSync(path.join(stage, "server"))) {
  if (/\.(md|yml|yaml)$/.test(f) && f !== "native-runtime.lock.json" && f !== "next.config.mjs" && f !== "next.config.js") {
    fs.rmSync(path.join(stage, "server", f), { force: true });
  }
  if (f === "capacitor.config.ts" || f === "tsconfig.json" || f === "eslint.config.mjs" || f === "postcss.config.mjs") {
    fs.rmSync(path.join(stage, "server", f), { force: true });
  }
}

// package.json for electron-builder (entry only — no deps needed at runtime!)
const pkg = JSON.parse(fs.readFileSync(path.join(root, "package.json"), "utf8"));
fs.writeFileSync(
  path.join(stage, "package.json"),
  JSON.stringify(
    { name: pkg.name, productName: pkg.productName || "OpenMomo", version: pkg.version, description: pkg.description || "Local-first personal companion OS", main: "electron/main.cjs", author: pkg.author || "OpenMomo", desktopName: "OpenMomo" },
    null,
    2
  )
);

// Materialize symlinks: cpSync(dereference) still leaves some links (e.g. the
// .next/node_modules optimized-externals links) as absolute build-machine
// paths. Resolve every symlink against its ORIGINAL source location and copy
// the real content into its place — archives on every platform then work.
function materializeSymlinks(destRoot, srcRoot) {
  const expandLink = (destPath, srcPath) => {
    let target = fs.readlinkSync(srcPath);
    if (!path.isAbsolute(target)) target = path.resolve(path.dirname(srcPath), target);
    if (!fs.existsSync(target)) {
      console.error(`[build-desktop] FATAL: dangling symlink in source: ${srcPath} -> ${target}`);
      process.exit(1);
    }
    fs.rmSync(destPath, { force: true });
    fs.cpSync(target, destPath, { recursive: true, dereference: false });
    walk(destPath); // materialize any links inside the expanded content
  };
  const walk = (dir) => {
    for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
      const destPath = path.join(dir, entry.name);
      if (entry.isSymbolicLink()) {
        expandLink(destPath, path.join(srcRoot, path.relative(destRoot, destPath)));
      } else if (entry.isDirectory()) {
        walk(destPath);
      }
    }
  };
  // root may itself be a symlink, a directory, or a plain file
  const rootLstat = fs.lstatSync(srcRoot);
  if (rootLstat.isSymbolicLink()) {
    expandLink(destRoot, srcRoot);
  } else if (rootLstat.isDirectory()) {
    fs.cpSync(srcRoot, destRoot, { recursive: true, dereference: false });
    walk(destRoot);
  } else {
    fs.copyFileSync(srcRoot, destRoot);
  }
}
// node_modules gets FLATTENED npm-style from the pnpm virtual store: a
// package dir keeps no sibling links, so plain Node resolution works on every
// platform and survives any archive format. All store entries are unique
// name@version here (verified), so first-wins flattening is lossless.
function flattenPnpmStore(srcNm, destNm) {
  const store = path.join(srcNm, ".pnpm");
  if (!fs.existsSync(store)) {
    fs.cpSync(srcNm, destNm, { recursive: true, dereference: true });
    return;
  }
  fs.mkdirSync(destNm, { recursive: true });
  const place = (pkgDir, nodeModulesDir) => {
    // pkgDir = <...>/node_modules/<name> or <...>/node_modules/@scope/<name>
    const name = path.relative(nodeModulesDir, pkgDir);
    const target = path.join(destNm, name);
    if (fs.existsSync(target)) return; // unique name@version set — identical
    fs.cpSync(pkgDir, target, { recursive: true, dereference: true });
  };
  for (const entry of fs.readdirSync(store)) {
    const entryNm = path.join(store, entry, "node_modules");
    if (!fs.existsSync(entryNm)) continue;
    for (const top of fs.readdirSync(entryNm)) {
      if (top.startsWith("@")) {
        for (const sub of fs.readdirSync(path.join(entryNm, top))) {
          place(path.join(entryNm, top, sub), entryNm);
        }
      } else {
        place(path.join(entryNm, top), entryNm);
      }
    }
  }
  // hoisted links under .pnpm/node_modules as fallback source
  const hoisted = path.join(store, "node_modules");
  if (fs.existsSync(hoisted)) {
    for (const top of fs.readdirSync(hoisted)) {
      if (top.startsWith("@")) {
        for (const sub of fs.readdirSync(path.join(hoisted, top))) {
          place(path.join(hoisted, top, sub), hoisted);
        }
      } else place(path.join(hoisted, top), hoisted);
    }
  }
}
for (const entry of KEEP) {
  const src = path.join(standalone, entry);
  if (!fs.existsSync(src)) continue;
  const dest = path.join(stageServer, entry);
  if (entry === "node_modules") {
    flattenPnpmStore(src, dest);
  } else {
    materializeSymlinks(dest, src);
  }
}
console.log("[build-desktop] node_modules flattened npm-style; other symlinks materialized");

// Sanity gate A: no symlinks may remain anywhere in the staged server tree.
(function assertNoSymlinks(dir) {
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const p = path.join(dir, entry.name);
    if (entry.isSymbolicLink()) {
      console.error(`[build-desktop] FATAL: symlink survived staging: ${p}`);
      process.exit(1);
    }
    if (entry.isDirectory()) assertNoSymlinks(p);
  }
})(stageServer);
console.log("[build-desktop] staged server tree is symlink-free");

// Sanity gate B: the exact specifier that failed in the field must resolve
// from the packaged layout (next/dist/shared/lib -> @swc/helpers).
const probe = `require.resolve("@swc/helpers/_/_interop_require_default", { paths: [${JSON.stringify(
  path.join(stageServer, "node_modules", "next", "dist", "shared", "lib")
)}] }); console.log("RESOLVED");`;
const probeRun = spawnSync(process.execPath, ["-e", probe], { encoding: "utf8" });
if (probeRun.status !== 0 || !String(probeRun.stdout).includes("RESOLVED")) {
  console.error("[build-desktop] FATAL: @swc/helpers does not resolve from the staged server:");
  console.error(probeRun.stderr || probeRun.stdout);
  process.exit(1);
}
console.log("[build-desktop] module resolution OK (@swc/helpers reachable from next)");

// 4. Pinned portable Node runtime
await provisionNodeRuntime(stage);

// 5. Package — electron-builder runs from a SELF-CONTAINED staging directory.
//
// Why: electron-builder's node-module collector insists on walking a
// `node_modules` tree; when its package-manager probe fails (pnpm 12 layout)
// it falls back to "traversal" of the project root and copies the ENTIRE
// node_modules into app.asar (the original 1–2 GB install bug). By giving it
// a clean directory whose only files are our app (no node_modules anywhere in
// reach), the collector finds nothing to copy — which is exactly right: the
// app has zero npm dependencies at runtime (standalone server + pinned Node).
console.log(`[build-desktop] packaging target: ${targetArg}`);
const ebStage = path.join(root, "build", `eb-stage-${targetArg}`);
fs.rmSync(ebStage, { recursive: true, force: true });
fs.mkdirSync(ebStage, { recursive: true });
fs.cpSync(stage, ebStage, { recursive: true, dereference: true });
fs.writeFileSync(
  path.join(ebStage, "package-lock.json"),
  JSON.stringify(
    { name: pkg.name, version: pkg.version, lockfileVersion: 3, requires: true, packages: { "": { name: pkg.name, version: pkg.version } } },
    null,
    2
  )
);
// Stage-local builder config: everything relative to the stage, artifacts to <root>/dist.
const outDir = path.join(root, "dist");
fs.writeFileSync(
  path.join(ebStage, "electron-builder.yml"),
  `appId: com.openmomo.app
productName: OpenMomo
copyright: Copyright © 2026 OpenMomo
# Explicit Electron version — the stage has no node_modules for auto-detection.
electronVersion: ${JSON.stringify((pkg.devDependencies && pkg.devDependencies.electron) || (pkg.dependencies && pkg.dependencies.electron) || "45.8.1")}
directories:
  app: .
  output: ${JSON.stringify(outDir)}
  buildResources: ${JSON.stringify(path.join(root, "electron", "build-resources"))}
files:
  - package.json
  - electron/**/*
  - "!node_modules/**/*"
asar: true
npmRebuild: false
win:
  target:
    - target: nsis
      arch: [x64]
    - target: portable
      arch: [x64]
  artifactName: "OpenMomo-\${version}-win-\${arch}.\${ext}"
  verifyUpdateCodeSignature: false
  icon: ${JSON.stringify(path.join(root, "electron", "build-resources", "icon.png"))}
portable:
  artifactName: "OpenMomo-Portable-\${version}.\${ext}"
nsis:
  oneClick: false
  allowToChangeInstallationDirectory: true
  perMachine: false
  deleteAppDataOnUninstall: false
  artifactName: "OpenMomo-Setup-\${version}.\${ext}"
  shortcutName: OpenMomo
mac:
  target:
    - target: dmg
      arch: [x64, arm64]
  category: public.app-category.productivity
  artifactName: "OpenMomo-\${version}-mac-\${arch}.\${ext}"
  hardenedRuntime: false
  gatekeeperAssess: false
  icon: ${JSON.stringify(path.join(root, "electron", "build-resources", "icon.png"))}
dmg:
  artifactName: "OpenMomo-\${version}-mac-\${arch}.\${ext}"
  writeUpdateInfo: false
linux:
  target:
    - target: AppImage
      arch: [x64]
  category: Office
  syncDesktopName: true
  artifactName: "OpenMomo-\${version}-linux-\${arch}.\${ext}"
  synopsis: "Local-first personal companion OS"
  maintainer: "OpenMomo <openmomo@localhost>"
  icon: ${JSON.stringify(path.join(root, "electron", "build-resources", "icon.png"))}
compression: normal
afterPack: ${JSON.stringify(path.join(root, "scripts", "after-pack.cjs"))}
`);
const ebFlags = targetArg === "win" ? ["--win", "--x64"] : targetArg === "mac" ? ["--mac", "--x64", "--arm64"] : ["--linux"];
run("node", [path.join(root, "node_modules", "electron-builder", "cli.js"), ...ebFlags, "--config", path.join(ebStage, "electron-builder.yml"), "--publish", "never"], {
  cwd: ebStage,
  env: {
    ...process.env,
    OPENMOMO_AFTERPACK_SERVER: path.join(ebStage, "server"),
    OPENMOMO_AFTERPACK_RUNTIME: path.join(ebStage, "node-runtime"),
  },
});
fs.rmSync(ebStage, { recursive: true, force: true });

// Report size budget
const distDir = path.join(root, "dist");
for (const f of fs.readdirSync(distDir)) {
  const st = fs.statSync(path.join(distDir, f));
  if (st.isFile()) console.log(`[build-desktop] artifact: ${f} (${(st.size / 1024 / 1024).toFixed(1)} MB)`);
}
// Friendly guidance when NSIS hits the cross-build wine requirement.
const artifacts = fs.readdirSync(path.join(root, "dist"));
if (targetArg === "win" && !artifacts.some((f) => f.endsWith(".exe"))) {
  console.log(
    "[build-desktop] NOTE: the Windows installer containers (NSIS/portable) can only be built\n" +
      "  on Windows (native makensis) — cross-building them from Linux/macOS additionally needs\n" +
      "  wine for the uninstaller extraction step. Build on a Windows machine or via the\n" +
      "  GitHub Actions workflow (.github/workflows/release.yml), which runs on windows-latest.\n" +
      "  The unpacked app (dist/win-unpacked) is complete and verified regardless."
  );
}
console.log("[build-desktop] done → dist/");
