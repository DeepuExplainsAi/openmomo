/**
 * OpenMomo server boot launcher (ships inside the standalone server dir).
 *
 * Next.js standalone embeds BUILD-MACHINE absolute paths (repoRoot,
 * outputFileTracingRoot, turbopack.root, appDir). When the app is installed to
 * a different path those references dangle and the server dies at startup —
 * the root cause of "Local server exited early (code 1)".
 *
 * At boot we recover the stale build root from the bundle itself and rewrite
 * every occurrence to the real install directory, then start the server.
 * Idempotent and safe.
 */
"use strict";
const fs = require("node:fs");
const path = require("node:path");

const here = path.resolve(__dirname); // .../resources/server (or any relocated copy)
const herePosix = here.split("\\").join("/");

/** Recover the stale build-machine root from required-server-files.json (appDir). */
function detectBuildRoot() {
  try {
    const meta = JSON.parse(fs.readFileSync(path.join(here, ".next", "required-server-files.json"), "utf8"));
    const appDir = typeof meta.appDir === "string" ? meta.appDir : "";
    if (appDir && path.resolve(appDir) !== here) return appDir;
  } catch {
    /* fall through */
  }
  return null;
}

function rewriteFile(file, buildRoot) {
  try {
    let text = fs.readFileSync(file, "utf8");
    const before = text;
    if (buildRoot) {
      text = text.split(buildRoot.split("\\").join("/")).join(herePosix);
      text = text.split(buildRoot.split("\\").join("\\\\")).join(herePosix);
      text = text.split(buildRoot).join(herePosix);
    }
    text = text.split("{{BUILD_ROOT}}").join(herePosix);
    if (text !== before) {
      fs.writeFileSync(file, text);
      console.log(`[openmomo] relocatable patch applied: ${path.relative(here, file)}`);
      return true;
    }
    return false;
  } catch (err) {
    console.warn(`[openmomo] relocatable patch skipped for ${file}: ${err.message}`);
    return false;
  }
}

const buildRoot = detectBuildRoot();
if (buildRoot) {
  console.log(`[openmomo] re-rooting bundle: ${buildRoot} -> ${herePosix}`);
  rewriteFile(path.join(here, "server.js"), buildRoot);
  rewriteFile(path.join(here, ".next", "required-server-files.json"), buildRoot);
} else {
  // Placeholder-only pass (make-relocatable already ran at build time).
  rewriteFile(path.join(here, "server.js"), null);
  rewriteFile(path.join(here, ".next", "required-server-files.json"), null);
}

// Pre-flight: the server needs node:sqlite (Node >= 22.13). Fail with a clear
// message instead of a cryptic module-load crash.
try {
  require("node:sqlite");
} catch {
  console.error(
    "[openmomo] This Node runtime (" +
      process.version +
      ") does not provide node:sqlite.\n" +
      "[openmomo] The packaged app always ships its own pinned Node runtime in " +
      "resources/node-runtime/. If you are running the server manually, use Node >= 22.13."
  );
  process.exit(1);
}

// Start the real server.
require(path.join(here, "server.js"));
