#!/usr/bin/env node
/**
 * Make the Next.js standalone bundle relocatable (build-time hardening).
 *
 * Next embeds the build-machine root in server.js + .next/required-server-files.json
 * (repoRoot / outputFileTracingRoot / turbopack.root / appDir). Any install to a
 * different path breaks those references. We rewrite them to a placeholder that
 * server/start.cjs substitutes with the real directory at boot.
 *
 * Also injects server/start.cjs into the bundle.
 */
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const standalone = process.argv[2]
  ? path.resolve(process.argv[2])
  : path.join(root, ".next", "standalone");

const buildRoot = root.split("\\").join("/");

let patched = 0;
for (const rel of ["server.js", ".next/required-server-files.json"]) {
  const file = path.join(standalone, rel);
  if (!fs.existsSync(file)) {
    console.warn(`[relocatable] missing ${rel} — skipped`);
    continue;
  }
  let text = fs.readFileSync(file, "utf8");
  const before = text;
  // Escaped JSON form first ("..."), then raw form.
  text = text.split(buildRoot).join("{{BUILD_ROOT}}");
  text = text.split(buildRoot.split("/").join("\\\\")).join("{{BUILD_ROOT}}");
  // Windows build roots (CI) → same placeholder.
  text = text.replace(/[A-Za-z]:\\\\[^\"]*?openm(?:use|omo)[^\"]*/g, "{{BUILD_ROOT}}");
  if (text !== before) {
    fs.writeFileSync(file, text);
    patched++;
    console.log(`[relocatable] patched ${rel}`);
  }
}

// Inject the boot launcher.
const launcherSrc = path.join(root, "server", "start.cjs");
const launcherDst = path.join(standalone, "start.cjs");
if (fs.existsSync(launcherSrc)) {
  fs.copyFileSync(launcherSrc, launcherDst);
  console.log("[relocatable] start.cjs injected");
}

console.log(`[relocatable] done — ${patched} file(s) patched in ${standalone}`);
