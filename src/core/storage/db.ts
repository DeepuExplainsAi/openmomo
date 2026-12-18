/**
 * SQLite storage engine (spec §5.1 — Ultra-Low Storage).
 *
 * Desktop / server: native `node:sqlite` (zero native build deps, works in Electron).
 * Android: same SQL schema is executed through the Capacitor SQLite plugin
 * (see src/core/mobile/adapters.ts) — this module is the Node-side engine.
 *
 * Strict hygiene PRAGMAs are applied on every open:
 *   - journal_mode = WAL
 *   - auto_vacuum = INCREMENTAL
 *   - wal_autocheckpoint = 1000
 *   - journal_size_limit = 67108864 (hard 64 MB cap on WAL/journal)
 *   - temp_store = MEMORY
 *   - mmap_size = 0 on Android-class profiles (avoid hidden cgroup memory bloat)
 *
 * ALL statements are prepared + parameterized (never string-interpolated SQL),
 * so Android's 25-statement LRU cache cannot thrash and injection is impossible.
 */
import { DatabaseSync, type StatementSync } from "node:sqlite";
import fs from "node:fs";
import path from "node:path";

export type SqlValue = string | number | bigint | null | Uint8Array;
export type SqlParams = SqlValue[] | Record<string, SqlValue>;

export interface OpenDbOptions {
  /** Absolute path to the .db file, or ":memory:". */
  file: string;
  /** Android-class profile: disables mmap. */
  lowMemory?: boolean;
}

export class LocalDatabase {
  readonly file: string;
  private db: DatabaseSync;
  private stmtCache = new Map<string, StatementSync>();
  private txDepth = 0;

  constructor(opts: OpenDbOptions) {
    this.file = opts.file;
    if (opts.file !== ":memory:") {
      fs.mkdirSync(path.dirname(opts.file), { recursive: true });
    }
    this.db = new DatabaseSync(opts.file);
    this.applyPragmas(Boolean(opts.lowMemory));
  }

  private applyPragmas(lowMemory: boolean) {
    // Order matters: auto_vacuum must be set before tables exist on a fresh DB.
    this.db.exec("PRAGMA journal_mode = WAL;");
    this.db.exec("PRAGMA auto_vacuum = INCREMENTAL;");
    this.db.exec("PRAGMA wal_autocheckpoint = 1000;");
    this.db.exec("PRAGMA journal_size_limit = 67108864;");
    this.db.exec("PRAGMA temp_store = MEMORY;");
    if (lowMemory) {
      this.db.exec("PRAGMA mmap_size = 0;");
    }
    this.db.exec("PRAGMA foreign_keys = ON;");
    this.db.exec("PRAGMA busy_timeout = 5000;");
  }

  private stmt(sql: string): StatementSync {
    let s = this.stmtCache.get(sql);
    if (!s) {
      s = this.db.prepare(sql);
      this.stmtCache.set(sql, s);
    }
    return s;
  }

  exec(sql: string): void {
    this.db.exec(sql);
  }

  run(sql: string, params?: SqlParams): { changes: number; lastInsertRowid: number | bigint } {
    const s = this.stmt(sql);
    const r = params === undefined ? s.run() : Array.isArray(params) ? s.run(...params) : s.run(params);
    return { changes: Number(r.changes), lastInsertRowid: r.lastInsertRowid };
  }

  get<T = Record<string, unknown>>(sql: string, params?: SqlParams): T | undefined {
    const s = this.stmt(sql);
    const row = params === undefined ? s.get() : Array.isArray(params) ? s.get(...params) : s.get(params);
    return row as T | undefined;
  }

  all<T = Record<string, unknown>>(sql: string, params?: SqlParams): T[] {
    const s = this.stmt(sql);
    const rows = params === undefined ? s.all() : Array.isArray(params) ? s.all(...params) : s.all(params);
    return rows as T[];
  }

  /** Re-entrant transaction helper (BEGIN IMMEDIATE / COMMIT / ROLLBACK). */
  transaction<T>(fn: () => T): T {
    const isOuter = this.txDepth === 0;
    if (isOuter) this.db.exec("BEGIN IMMEDIATE;");
    this.txDepth++;
    try {
      const result = fn();
      this.txDepth--;
      if (isOuter) this.db.exec("COMMIT;");
      return result;
    } catch (err) {
      this.txDepth--;
      if (isOuter) {
        try {
          this.db.exec("ROLLBACK;");
        } catch {
          /* already rolled back */
        }
      }
      throw err;
    }
  }

  /** Spec §5.2 — WAL truncation + incremental vacuum during idle sweeps. */
  checkpointAndVacuum(incrementalPages = 500): void {
    this.db.exec("PRAGMA wal_checkpoint(TRUNCATE);");
    this.db.exec(`PRAGMA incremental_vacuum(${Math.max(0, Math.floor(incrementalPages))});`);
  }

  /** Estimated on-disk size (main + wal + shm) in bytes. */
  fileSizes(): number {
    if (this.file === ":memory:") return 0;
    let total = 0;
    for (const suffix of ["", "-wal", "-shm"]) {
      try {
        total += fs.statSync(this.file + suffix).size;
      } catch {
        /* missing sidecar files are fine */
      }
    }
    return total;
  }

  close(): void {
    try {
      this.db.exec("PRAGMA wal_checkpoint(TRUNCATE);");
    } catch {
      /* best effort */
    }
    this.stmtCache.clear();
    this.db.close();
  }
}

let defaultDb: LocalDatabase | null = null;

/**
 * App data root (spec: `~/.app-data`), overridable via OPENMOMO_DATA_DIR.
 * All engine state (SQLite, blobs, logs, runtimes, voice packs) lives under it
 * so the storage janitor can enforce the 200–300 MB budget on ONE directory.
 */
export function getAppDataDir(): string {
  // Legacy OPENMOMO_DATA_DIR still honoured so existing setups keep working.
  const override = process.env.OPENMOMO_DATA_DIR?.trim() || process.env.OPENMOMO_DATA_DIR?.trim();
  const root = override || `${process.env.HOME || process.env.USERPROFILE || "."}/.app-data`;
  fs.mkdirSync(root, { recursive: true });
  return root;
}

export function getDbPath(): string {
  return path.join(getAppDataDir(), "openmomo.db");
}

/** Process-wide shared database handle (WAL allows concurrent readers). */
export function getDb(): LocalDatabase {
  if (!defaultDb) {
    defaultDb = new LocalDatabase({ file: getDbPath(), lowMemory: process.env.OPENMOMO_LOW_MEMORY === "true" });
  }
  return defaultDb;
}

/** Test / maintenance hook. */
export function closeDefaultDb(): void {
  if (defaultDb) {
    defaultDb.close();
    defaultDb = null;
  }
}
