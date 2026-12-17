/**
 * Mobile platform adapters (spec §6) — the native plugin layer behind the
 * in-process bridge:
 *   - Database: @capacitor-community/sqlite (full SQL + PRAGMAs, parameterized)
 *   - Secrets:  Android Keystore via @capgo/capacitor-secure-storage
 *   - Files:    @capacitor/filesystem (sandboxed app storage)
 *   - Shell:    strict toggle-gated (OFF by default → denied)
 *   - Voice:    Sherpa-ONNX native plugin (OpenmuseVoice)
 *
 * Everything runs on-device: zero cloud server (spec §6.4).
 */

export interface MobileKeyValueStore {
  get(key: string): Promise<string | null>;
  set(key: string, value: string): Promise<void>;
  remove(key: string): Promise<void>;
  keys(): Promise<string[]>;
}

/** Android Keystore-backed secret storage (raw values never leave the TEE). */
export class KeystoreSecretStore implements MobileKeyValueStore {
  private async plugin(): Promise<{
    get: (o: { key: string }) => Promise<{ value: string | null }>;
    set: (o: { key: string; value: string }) => Promise<void>;
    remove: (o: { key: string }) => Promise<void>;
    keys: () => Promise<{ keys: string[] }>;
  } | null> {
    try {
      const mod = await import("@capgo/capacitor-secure-storage");
      return (mod as unknown as { SecureStorage: never }).SecureStorage ?? (mod as never);
    } catch {
      return null;
    }
  }

  async get(key: string): Promise<string | null> {
    const p = await this.plugin();
    if (!p) return null;
    try {
      const r = await p.get({ key });
      return r?.value ?? null;
    } catch {
      return null;
    }
  }
  async set(key: string, value: string): Promise<void> {
    const p = await this.plugin();
    if (!p) throw new Error("Secure Storage plugin unavailable.");
    await p.set({ key, value });
  }
  async remove(key: string): Promise<void> {
    const p = await this.plugin();
    if (!p) return;
    try {
      await p.remove({ key });
    } catch {
      /* already gone */
    }
  }
  async keys(): Promise<string[]> {
    const p = await this.plugin();
    if (!p) return [];
    try {
      return (await p.keys()).keys || [];
    } catch {
      return [];
    }
  }
}

/** SQLite over the Capacitor plugin with the spec §5.1 hygiene PRAGMAs. */
export class CapacitorSqlite {
  private ready = false;

  private async db(): Promise<{
    open: (o: { database: string; encrypted?: boolean }) => Promise<void>;
    execute: (o: { statements: string[] }) => Promise<void>;
    query: (o: { statement: string; values?: unknown[] }) => Promise<{ values: Record<string, unknown>[] }>;
    run: (o: { statement: string; values?: unknown[] }) => Promise<{ changes: number }>;
    close: (o: { database: string }) => Promise<void>;
  }> {
    const mod = await import("@capacitor-community/sqlite");
    const capSQLite = (mod as unknown as { CapacitorSQLite: never }).CapacitorSQLite;
    return capSQLite as never;
  }

  async init(): Promise<void> {
    if (this.ready) return;
    const db = await this.db();
    await db.open({ database: "openmuse", encrypted: false });
    // Spec §5.1 — same hygiene PRAGMAs as the desktop engine.
    await db.execute({
      statements: [
        "PRAGMA journal_mode = WAL;",
        "PRAGMA auto_vacuum = INCREMENTAL;",
        "PRAGMA wal_autocheckpoint = 1000;",
        "PRAGMA journal_size_limit = 67108864;",
        "PRAGMA temp_store = MEMORY;",
        "PRAGMA mmap_size = 0;", // Android memory rule (spec §5.1)
        "PRAGMA foreign_keys = ON;",
      ],
    });
    await this.createSchema();
    this.ready = true;
  }

  private async createSchema(): Promise<void> {
    const db = await this.db();
    await db.execute({
      statements: [
        `CREATE TABLE IF NOT EXISTS kv (key TEXT PRIMARY KEY, value TEXT NOT NULL);`,
        `CREATE TABLE IF NOT EXISTS state_sections (section TEXT PRIMARY KEY, json TEXT NOT NULL, updated_at TEXT NOT NULL);`,
        `CREATE TABLE IF NOT EXISTS messages (id TEXT PRIMARY KEY, thread_id TEXT NOT NULL, role TEXT NOT NULL, content TEXT NOT NULL, timestamp TEXT NOT NULL, via_voice INTEGER NOT NULL DEFAULT 0, tool_traces TEXT, approval_id TEXT, created_at INTEGER NOT NULL);`,
        `CREATE INDEX IF NOT EXISTS idx_messages_thread ON messages(thread_id, created_at);`,
        `CREATE TABLE IF NOT EXISTS approvals (id TEXT PRIMARY KEY, thread_id TEXT NOT NULL, tool_name TEXT NOT NULL, toolkit TEXT NOT NULL, title TEXT NOT NULL, description TEXT NOT NULL, args TEXT NOT NULL, status TEXT NOT NULL, created_at TEXT NOT NULL, result TEXT);`,
        `CREATE TABLE IF NOT EXISTS approval_policies (toolkit TEXT NOT NULL, tool_name TEXT NOT NULL, policy TEXT NOT NULL, updated_at TEXT NOT NULL, PRIMARY KEY (toolkit, tool_name));`,
        `CREATE TABLE IF NOT EXISTS blobs (sha256 TEXT PRIMARY KEY, rel_path TEXT NOT NULL, size_bytes INTEGER NOT NULL, ref_count INTEGER NOT NULL DEFAULT 0, ttl_at INTEGER, pinned INTEGER NOT NULL DEFAULT 0, created_at INTEGER NOT NULL);`,
        `CREATE TABLE IF NOT EXISTS logs (id INTEGER PRIMARY KEY AUTOINCREMENT, level TEXT NOT NULL, message TEXT NOT NULL, created_at INTEGER NOT NULL);`,
      ],
    });
  }

  /** Parameterized queries only (spec §5.1 — Android statement-cache safety). */
  async query<T = Record<string, unknown>>(statement: string, values: unknown[] = []): Promise<T[]> {
    await this.init();
    const db = await this.db();
    const res = await db.query({ statement, values });
    return (res.values || []) as T[];
  }

  async run(statement: string, values: unknown[] = []): Promise<number> {
    await this.init();
    const db = await this.db();
    const res = await db.run({ statement, values });
    return res.changes ?? 0;
  }

  /** Spec §5.2 — WAL truncation + incremental vacuum during sweeps. */
  async checkpointAndVacuum(): Promise<void> {
    await this.init();
    const db = await this.db();
    await db.execute({ statements: ["PRAGMA wal_checkpoint(TRUNCATE);", "PRAGMA incremental_vacuum(500);"] });
  }
}

/** Permission-gated local shell (spec §4.3 — strict master toggle, OFF default). */
export class GatedMobileShell {
  constructor(private readonly isEnabled: () => Promise<boolean>) {}

  async assertAllowed(): Promise<void> {
    if (!(await this.isEnabled())) {
      throw new Error("Local File & Shell Access is disabled. Enable it in Settings (OFF by default).");
    }
  }

  /**
   * Sandboxed workspace command runner. Android has no general-purpose shell
   * for third-party apps; commands run through the optional Termux bridge when
   * present, otherwise the sandboxed JS file tools cover workspace operations.
   */
  async run(command: string): Promise<{ output: string; exitCode: number }> {
    await this.assertAllowed();
    try {
      const termux = (globalThis as { TermuxShell?: { exec: (c: string) => Promise<{ output: string; code: number }> } }).TermuxShell;
      if (termux) {
        const r = await termux.exec(command);
        return { output: r.output, exitCode: r.code };
      }
      return {
        output:
          "Termux bridge not installed. Workspace file tools are available; install the Termux:API bridge for full shell execution.",
        exitCode: 0,
      };
    } catch (err) {
      return { output: err instanceof Error ? err.message : String(err), exitCode: 1 };
    }
  }
}

/** Sherpa-ONNX native voice plugin interface (spec §6 — native plugin layer). */
export interface NativeVoicePlugin {
  synthesize(text: string, packId: string): Promise<{ wavBase64: string }>;
  transcribe(audioBase64: string, packId: string): Promise<{ text: string }>;
  listPacks(): Promise<{ id: string; kind: string; installed: boolean }[]>;
}

export function getNativeVoicePlugin(): NativeVoicePlugin | null {
  return ((globalThis as { OpenmuseVoice?: NativeVoicePlugin }).OpenmuseVoice ?? null);
}
