// electron-builder afterPack hook — trim the Electron distribution.
//
// Keeps installed size inside the 200–300 MB spec budget:
//  * locales: keep en + en-US only (UI is English) — saves ~45–55 MB
//  * default_app / docs leftovers if present
"use strict";

const fs = require("node:fs");
const path = require("node:path");

exports.default = async function afterPack(context) {
  const resources = context.packager.getResourcesDir(context.appOutDir);

  // electron-builder's file matcher silently drops `node_modules/**` and
  // dotfiles (`.next/**`) from extraResources — and the standalone server needs
  // both. Copy the trees ourselves here (afterPack runs before the target
  // packaging step, so everything we place in appOutDir ships).
  const serverSrc = process.env.OPENMOMO_AFTERPACK_SERVER;
  const runtimeSrc = process.env.OPENMOMO_AFTERPACK_RUNTIME;
  if (!serverSrc || !runtimeSrc) {
    throw new Error("after-pack: OPENMOMO_AFTERPACK_SERVER / OPENMOMO_AFTERPACK_RUNTIME not set — run via scripts/build-desktop.mjs");
  }
  fs.rmSync(path.join(resources, "server"), { recursive: true, force: true });
  fs.cpSync(serverSrc, path.join(resources, "server"), { recursive: true, dereference: true });
  fs.rmSync(path.join(resources, "node-runtime"), { recursive: true, force: true });
  fs.cpSync(runtimeSrc, path.join(resources, "node-runtime"), { recursive: true, dereference: true });
  console.log("[after-pack] server + node-runtime copied into resources/");

  const localesDir = path.join(resources, "locales");
  if (fs.existsSync(localesDir)) {
    const keep = new Set(["en-US.pak", "en.pak"]);
    for (const f of fs.readdirSync(localesDir)) {
      if (!keep.has(f)) {
        try {
          fs.rmSync(path.join(localesDir, f), { force: true });
        } catch {}
      }
    }
  }
  // Windows layout: locales sits next to the exe
  const winLocales = path.join(context.appOutDir, "locales");
  if (fs.existsSync(winLocales)) {
    const keep = new Set(["en-US.pak", "en.pak"]);
    for (const f of fs.readdirSync(winLocales)) {
      if (!keep.has(f)) {
        try {
          fs.rmSync(path.join(winLocales, f), { force: true });
        } catch {}
      }
    }
  }
  console.log("[after-pack] locales pruned (kept en-US)");
};
