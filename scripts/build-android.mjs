#!/usr/bin/env node
/**
 * Local Android build orchestrator (mirror of .github/workflows/build-android.yml):
 *   1. Static web export (out/)
 *   2. Capacitor sync
 *   3. Gradle assembleDebug + assembleRelease (voice engine is auto-provisioned
 *      and SHA-256-verified by android/app/voice-engine.gradle)
 *
 * Requires: JDK 17+, Android SDK (ANDROID_HOME). Output APKs:
 *   android/app/build/outputs/apk/debug/app-debug.apk   (installable)
 *   android/app/build/outputs/apk/release/app-release-unsigned.apk
 */
import { spawnSync } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");

function run(cmd, args, opts = {}) {
  const res = spawnSync(cmd, args, { cwd: root, stdio: "inherit", shell: process.platform === "win32", ...opts });
  if ((res.status ?? 1) !== 0) process.exit(res.status ?? 1);
}

console.log("[build-android] 1/3 static export…");
run(process.execPath, [path.join(root, "scripts", "build-export.mjs")]);

console.log("[build-android] 2/3 capacitor sync…");
run("npx", ["cap", "sync", "android"]);

console.log("[build-android] 3/3 gradle…");
const gradlew = path.join(root, "android", "gradlew");
fs.chmodSync(gradlew, 0o755);
run(gradlew, ["assembleDebug", "--no-daemon"], { cwd: path.join(root, "android") });
run(gradlew, ["assembleRelease", "--no-daemon"], { cwd: path.join(root, "android") });

console.log("[build-android] done → android/app/build/outputs/apk/");
