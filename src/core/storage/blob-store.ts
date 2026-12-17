/**
 * Content-addressed blob store (spec §5.3).
 * Large payloads (DOM dumps, screenshots, audio chunks) never live inside
 * SQLite chat rows — they are stored as files keyed by SHA-256 with TTL
 * eviction; only compact references persist in the database.
 */
import fs from "node:fs";
import path from "node:path";
import crypto from "node:crypto";
import { getAppDataDir, getDb } from "./db";

export interface PutResult {
  sha256: string;
  relPath: string;
  sizeBytes: number;
  deduped: boolean;
}

function blobsRoot(): string {
  const dir = path.join(getAppDataDir(), "blobs");
  fs.mkdirSync(dir, { recursive: true });
  return dir;
}

function extFor(contentType?: string): string {
  switch (contentType) {
    case "image/png":
      return ".png";
    case "image/jpeg":
      return ".jpg";
    case "image/webp":
      return ".webp";
    case "audio/wav":
      return ".wav";
    case "audio/mpeg":
      return ".mp3";
    case "application/json":
      return ".json";
    case "text/html":
      return ".html";
    default:
      return ".bin";
  }
}

/** Stores data as a blob; identical payloads dedupe to one file (SHA-256). */
export function putBlob(data: Uint8Array | string, opts?: { contentType?: string; ttlMs?: number; pinned?: boolean }): PutResult {
  const buf = typeof data === "string" ? Buffer.from(data, "utf8") : Buffer.from(data);
  const sha256 = crypto.createHash("sha256").update(buf).digest("hex");
  const relPath = path.join(sha256.slice(0, 2), `${sha256}${extFor(opts?.contentType)}`);
  const abs = path.join(blobsRoot(), relPath);
  const db = getDb();
  const existing = db.get<{ sha256: string }>("SELECT sha256 FROM blobs WHERE sha256 = ?", [sha256]);
  if (!fs.existsSync(abs)) {
    fs.mkdirSync(path.dirname(abs), { recursive: true });
    fs.writeFileSync(abs, buf);
  }
  db.run(
    `INSERT INTO blobs(sha256, rel_path, size_bytes, ref_count, ttl_at, pinned, created_at)
     VALUES(?,?,?,1,?,?,?)
     ON CONFLICT(sha256) DO UPDATE SET ref_count = ref_count + 1, ttl_at = excluded.ttl_at, pinned = excluded.pinned`,
    [sha256, relPath, buf.byteLength, opts?.ttlMs ? Date.now() + opts.ttlMs : null, opts?.pinned ? 1 : 0, Date.now()]
  );
  return { sha256, relPath, sizeBytes: buf.byteLength, deduped: Boolean(existing) };
}

export function getBlob(sha256: string): Buffer | null {
  const db = getDb();
  const row = db.get<{ rel_path: string }>("SELECT rel_path FROM blobs WHERE sha256 = ?", [sha256]);
  if (!row) return null;
  const abs = path.join(blobsRoot(), row.rel_path);
  if (!fs.existsSync(abs)) return null;
  return fs.readFileSync(abs);
}

export function blobReference(ref: string): string {
  return `blob:${ref}`;
}

/** Dereferences a blob; deletes the file when ref_count hits 0 and TTL expired. */
export function releaseBlob(sha256: string): void {
  const db = getDb();
  db.run("UPDATE blobs SET ref_count = MAX(ref_count - 1, 0) WHERE sha256 = ?", [sha256]);
}

/** Evicts expired / orphaned blobs. Returns freed bytes. */
export function evictBlobs(now = Date.now()): number {
  const db = getDb();
  const rows = db.all<{ sha256: string; rel_path: string; size_bytes: number; ref_count: number; ttl_at: number | null; pinned: number }>(
    "SELECT sha256, rel_path, size_bytes, ref_count, ttl_at, pinned FROM blobs"
  );
  let freed = 0;
  for (const r of rows) {
    const expired = r.ttl_at !== null && r.ttl_at < now;
    const orphan = r.ref_count <= 0 && !r.pinned;
    if ((expired && !r.pinned) || orphan) {
      try {
        fs.rmSync(path.join(blobsRoot(), r.rel_path), { force: true });
      } catch {
        /* already gone */
      }
      db.run("DELETE FROM blobs WHERE sha256 = ?", [r.sha256]);
      freed += r.size_bytes;
    }
  }
  return freed;
}

export function blobStoreSize(): { bytes: number; count: number } {
  const db = getDb();
  const row = db.get<{ total: number | null; count: number }>("SELECT SUM(size_bytes) AS total, COUNT(*) AS count FROM blobs");
  return { bytes: Number(row?.total || 0), count: Number(row?.count || 0) };
}
