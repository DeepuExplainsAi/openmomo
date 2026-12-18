/**
 * Automated Storage Janitor (spec §5.2) — runs on app startup and every 24 h.
 *
 * Hard budget cap: target soft 200 MB / hard 300 MB of app data
 * (excluding user-downloaded GGUF / voice models).
 *
 * Rules:
 *  1. Delete ephemeral browser/MCP temp profiles immediately on session close
 *     (and sweep leftovers here).
 *  2. Cap Electron/WebView HTTP & GPU disk cache to 50 MB.
 *  3. Rotate/delete log files older than 7 days (max 10 MB total logs).
 *  4. PRAGMA wal_checkpoint(TRUNCATE) + incremental_vacuum(500) during idle.
 *  5. Dedupe media by SHA-256, convert screenshots to WebP q75, auto-prune
 *     unpinned tool screenshots older than 14 days.
 */
import fs from "node:fs";
import path from "node:path";
import crypto from "node:crypto";
import { getAppDataDir, getDb } from "./db";
import { evictBlobs, putBlob, blobStoreSize } from "./blob-store";

const SOFT_CAP_BYTES = 200 * 1024 * 1024;
const HARD_CAP_BYTES = 300 * 1024 * 1024;
const MAX_LOG_BYTES = 10 * 1024 * 1024;
const LOG_MAX_AGE_MS = 7 * 24 * 60 * 60 * 1000;
const SCREENSHOT_MAX_AGE_MS = 14 * 24 * 60 * 60 * 1000;
const WEBP_QUALITY = 75;

export interface JanitorReport {
  ranAt: number;
  durationMs: number;
  totalBytesBefore: number;
  totalBytesAfter: number;
  freedBytes: number;
  actions: string[];
  underBudget: boolean;
}

export interface StorageUsage {
  totalBytes: number;
  budgetBytes: number;
  softBudgetBytes: number;
  byDir: Record<string, number>;
  blobCount: number;
  dbBytes: number;
  excludedBytes: number;
}

function dirSize(dir: string): number {
  let total = 0;
  let entries: fs.Dirent[];
  try {
    entries = fs.readdirSync(dir, { withFileTypes: true });
  } catch {
    return 0;
  }
  for (const e of entries) {
    const p = path.join(dir, e.name);
    try {
      if (e.isDirectory()) total += dirSize(p);
      else if (e.isFile()) total += fs.statSync(p).size;
    } catch {
      /* vanished mid-sweep */
    }
  }
  return total;
}

/**
 * Usage excludes user-downloaded model assets (voice packs, GGUF, runtime
 * binaries) per spec — those are deliberate downloads outside the budget.
 */
export function getStorageUsage(): StorageUsage {
  const root = getAppDataDir();
  const byDir: Record<string, number> = {};
  let total = 0;
  let excluded = 0;
  for (const name of fs.readdirSync(root)) {
    const p = path.join(root, name);
    const size = dirSize(p);
    byDir[name] = size;
    if (name === "voices" || name === "runtimes" || name === "models") {
      excluded += size;
    } else {
      total += size;
    }
  }
  const blobs = blobStoreSize();
  return {
    totalBytes: total,
    budgetBytes: HARD_CAP_BYTES,
    softBudgetBytes: SOFT_CAP_BYTES,
    byDir,
    blobCount: blobs.count,
    dbBytes: byDir["openmomo.db"] || 0,
    excludedBytes: excluded,
  };
}

/** Rule 3 — rotate & delete old log files, enforce 10 MB total. */
function sweepLogs(): { freed: number; action: string | null } {
  const logDir = path.join(getAppDataDir(), "logs");
  if (!fs.existsSync(logDir)) return { freed: 0, action: null };
  let freed = 0;
  const now = Date.now();
  const kept: { file: string; size: number; mtime: number }[] = [];
  for (const name of fs.readdirSync(logDir)) {
    const p = path.join(logDir, name);
    try {
      const st = fs.statSync(p);
      if (!st.isFile()) continue;
      if (now - st.mtimeMs > LOG_MAX_AGE_MS) {
        fs.rmSync(p, { force: true });
        freed += st.size;
      } else {
        kept.push({ file: p, size: st.size, mtime: st.mtimeMs });
      }
    } catch {
      /* ignore */
    }
  }
  // Enforce total cap: delete oldest first.
  kept.sort((a, b) => a.mtime - b.mtime);
  let keptTotal = kept.reduce((s, k) => s + k.size, 0);
  while (keptTotal > MAX_LOG_BYTES && kept.length > 0) {
    const victim = kept.shift()!;
    try {
      fs.rmSync(victim.file, { force: true });
      freed += victim.size;
      keptTotal -= victim.size;
    } catch {
      /* ignore */
    }
  }
  return { freed, action: freed > 0 ? `logs: freed ${fmt(freed)}` : null };
}

/** Rule 1 — leftover ephemeral browser/MCP temp profiles. */
function sweepTempProfiles(): { freed: number; action: string | null } {
  const tmpRoot = path.join(getAppDataDir(), "tmp");
  if (!fs.existsSync(tmpRoot)) return { freed: 0, action: null };
  let freed = 0;
  for (const name of fs.readdirSync(tmpRoot)) {
    const p = path.join(tmpRoot, name);
    try {
      const st = fs.statSync(p);
      // Anything older than 6 h in tmp/ is stale (sessions auto-delete on close).
      if (Date.now() - st.mtimeMs > 6 * 60 * 60 * 1000) {
        freed += dirSize(p);
        fs.rmSync(p, { recursive: true, force: true });
      }
    } catch {
      /* ignore */
    }
  }
  return { freed, action: freed > 0 ? `temp profiles: freed ${fmt(freed)}` : null };
}

/** Rule 2 — enforce 50 MB disk cache budget (Electron/WebView cache dirs). */
function sweepCaches(): { freed: number; action: string | null } {
  const cacheDirs = ["cache", "GPUCache", "Code Cache"].map((n) => path.join(getAppDataDir(), n));
  let freed = 0;
  for (const dir of cacheDirs) {
    if (!fs.existsSync(dir)) continue;
    const size = dirSize(dir);
    if (size > 50 * 1024 * 1024) {
      freed += size;
      fs.rmSync(dir, { recursive: true, force: true });
      fs.mkdirSync(dir, { recursive: true });
    }
  }
  return { freed, action: freed > 0 ? `caches: freed ${fmt(freed)}` : null };
}

/**
 * Rule 5 — dedupe media by SHA-256, convert screenshots to WebP q75 (when the
 * optional `sharp` module is available), prune unpinned screenshots >14 days.
 */
async function sweepMedia(): Promise<{ freed: number; action: string | null }> {
  const mediaDir = path.join(getAppDataDir(), "media");
  if (!fs.existsSync(mediaDir)) return { freed: 0, action: null };
  let freed = 0;
  const actions: string[] = [];
  const byHash = new Map<string, string[]>();
  const now = Date.now();

  for (const name of fs.readdirSync(mediaDir)) {
    const p = path.join(mediaDir, name);
    try {
      const st = fs.statSync(p);
      if (!st.isFile()) continue;
      const isScreenshot = /screen|shot|capture/i.test(name);
      if (isScreenshot && now - st.mtimeMs > SCREENSHOT_MAX_AGE_MS && !name.includes("pinned")) {
        freed += st.size;
        fs.rmSync(p, { force: true });
        continue;
      }
      const hash = crypto.createHash("sha256").update(fs.readFileSync(p)).digest("hex");
      const list = byHash.get(hash) || [];
      list.push(p);
      byHash.set(hash, list);
    } catch {
      /* ignore */
    }
  }

  for (const [, files] of byHash) {
    if (files.length > 1) {
      for (const dup of files.slice(1)) {
        try {
          freed += fs.statSync(dup).size;
          fs.rmSync(dup, { force: true });
        } catch {
          /* ignore */
        }
      }
      actions.push(`dedupe: removed ${files.length - 1} duplicate(s)`);
    }
  }

  // WebP conversion for large PNG screenshots (optional sharp; graceful skip).
  try {
    const sharpMod = (await import("sharp")).default;
    for (const name of fs.readdirSync(mediaDir)) {
      const p = path.join(mediaDir, name);
      if (!/\.(png|jpg|jpeg)$/i.test(name)) continue;
      const st = fs.statSync(p);
      if (st.size < 256 * 1024) continue; // only convert sizeable images
      const webpPath = p.replace(/\.(png|jpe?g)$/i, ".webp");
      await sharpMod(p).webp({ quality: WEBP_QUALITY }).toFile(webpPath);
      const newSt = fs.statSync(webpPath);
      if (newSt.size < st.size) {
        freed += st.size - newSt.size;
        fs.rmSync(p, { force: true });
        actions.push(`webp: ${name} ${fmt(st.size)} → ${fmt(newSt.size)}`);
      } else {
        fs.rmSync(webpPath, { force: true });
      }
    }
  } catch {
    // sharp not installed → keep original formats (dedupe + prune still apply).
  }

  return { freed, action: actions.length ? `media: ${actions.slice(0, 3).join("; ")}` : null };
}

/** Rule 4 + blob TTL eviction + DB checkpoint. */
function sweepDatabase(): { freed: number; action: string | null } {
  const db = getDb();
  const before = db.fileSizes();
  db.checkpointAndVacuum(500);
  const blobFreed = evictBlobs();
  const after = db.fileSizes();
  const freed = Math.max(0, before - after) + blobFreed;
  return {
    freed,
    action: freed > 0 ? `db: checkpoint+vacuum freed ${fmt(freed)}` : null,
  };
}

/** Recursively delete oldest unpinned blobs/logs until under the hard cap. */
function enforceHardBudget(currentBytes: number): { freed: number; action: string | null } {
  if (currentBytes <= HARD_CAP_BYTES) return { freed: 0, action: null };
  let freed = 0;
  const logDir = path.join(getAppDataDir(), "logs");
  if (fs.existsSync(logDir)) {
    const files = fs
      .readdirSync(logDir)
      .map((n) => {
        const p = path.join(logDir, n);
        try {
          return { p, size: fs.statSync(p).size, mtime: fs.statSync(p).mtimeMs };
        } catch {
          return null;
        }
      })
      .filter((x): x is { p: string; size: number; mtime: number } => Boolean(x))
      .sort((a, b) => a.mtime - b.mtime);
    for (const f of files) {
      if (currentBytes - freed <= SOFT_CAP_BYTES) break;
      fs.rmSync(f.p, { force: true });
      freed += f.size;
    }
  }
  return { freed, action: freed > 0 ? `hard-cap: purged ${fmt(freed)}` : null };
}

export async function runJanitor(): Promise<JanitorReport> {
  const t0 = Date.now();
  const root = getAppDataDir();
  const before = getStorageUsage().totalBytes;
  const actions: string[] = [];

  for (const sweep of [sweepTempProfiles(), sweepCaches(), sweepLogs(), sweepDatabase()]) {
    if (sweep.action) actions.push(sweep.action);
  }

  const media = await sweepMedia();
  if (media.action) actions.push(media.action);

  const hard = enforceHardBudget(getStorageUsage().totalBytes);
  if (hard.action) actions.push(hard.action);

  const after = getStorageUsage().totalBytes;
  void root;
  return {
    ranAt: t0,
    durationMs: Date.now() - t0,
    totalBytesBefore: before,
    totalBytesAfter: after,
    freedBytes: Math.max(0, before - after),
    actions,
    underBudget: after <= HARD_CAP_BYTES,
  };
}

/** Startup + every-24h daemon (spec §5.2). */
export function startJanitorScheduler(intervalMs = 24 * 60 * 60 * 1000): NodeJS.Timeout {
  void runJanitor().catch(() => undefined);
  const timer = setInterval(() => {
    void runJanitor().catch(() => undefined);
  }, intervalMs);
  timer.unref?.();
  return timer;
}

function fmt(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

export { SOFT_CAP_BYTES, HARD_CAP_BYTES, putBlob };
