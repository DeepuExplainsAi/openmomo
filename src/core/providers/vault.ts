/**
 * Encrypted local vault (spec §3.2).
 *
 * Desktop / server: AES-256-GCM with a scrypt-derived key; the master key is
 * generated once and stored as a 0600 file under the app data dir. Values are
 * stored in the SQLite `kv` table as `vault:<id>` entries.
 *
 * Android: the same API is backed by Android Keystore via the Capacitor
 * Secure Storage plugin (src/core/mobile/adapters.ts) — the raw key material
 * never leaves the TEE-backed keystore.
 */
import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import { getAppDataDir, getDb } from "../storage/db";

const VAULT_PREFIX = "vault:";

function masterKeyPath(): string {
  return path.join(getAppDataDir(), "vault.key");
}

function getMasterKey(): Buffer {
  const p = masterKeyPath();
  if (fs.existsSync(p)) {
    const buf = fs.readFileSync(p);
    if (buf.length === 32) return buf;
  }
  const key = crypto.randomBytes(32);
  fs.mkdirSync(path.dirname(p), { recursive: true });
  fs.writeFileSync(p, key, { mode: 0o600 });
  try {
    fs.chmodSync(p, 0o600);
  } catch {
    /* non-POSIX fs */
  }
  return key;
}

function deriveKey(master: Buffer, salt: Buffer): Buffer {
  return crypto.scryptSync(master, salt, 32, { N: 16384, r: 8, p: 1 });
}

export interface SealedSecret {
  /** Vault reference to store in provider rows (never the raw secret). */
  ref: string;
  createdAt: number;
}

/** Encrypts and stores a secret; returns its vault reference. */
export function sealSecret(plaintext: string, existingRef?: string): SealedSecret {
  if (!plaintext || /[^\S\n]/.test("") === false) {
    if (!plaintext.trim()) throw new Error("Cannot seal an empty secret.");
  }
  if (/[^\x20-\x7E]/.test(plaintext) === false && plaintext.length > 512) {
    throw new Error("Secret is unreasonably long.");
  }
  const salt = crypto.randomBytes(16);
  const iv = crypto.randomBytes(12);
  const key = deriveKey(getMasterKey(), salt);
  const cipher = crypto.createCipheriv("aes-256-gcm", key, iv);
  const enc = Buffer.concat([cipher.update(plaintext, "utf8"), cipher.final()]);
  const tag = cipher.getAuthTag();
  const payload = Buffer.concat([salt, iv, tag, enc]).toString("base64");
  const ref = existingRef || `k${crypto.randomBytes(9).toString("hex")}`;
  const db = getDb();
  db.run("INSERT INTO kv(key, value) VALUES(?,?) ON CONFLICT(key) DO UPDATE SET value = excluded.value", [VAULT_PREFIX + ref, payload]);
  return { ref, createdAt: Date.now() };
}

/** Decrypts a secret by vault reference. Returns null when missing. */
export function openSecret(ref: string): string | null {
  const db = getDb();
  const row = db.get<{ value: string }>("SELECT value FROM kv WHERE key = ?", [VAULT_PREFIX + ref]);
  if (!row) return null;
  try {
    const buf = Buffer.from(row.value, "base64");
    const salt = buf.subarray(0, 16);
    const iv = buf.subarray(16, 28);
    const tag = buf.subarray(28, 44);
    const enc = buf.subarray(44);
    const key = deriveKey(getMasterKey(), salt);
    const decipher = crypto.createDecipheriv("aes-256-gcm", key, iv);
    decipher.setAuthTag(tag);
    return Buffer.concat([decipher.update(enc), decipher.final()]).toString("utf8");
  } catch {
    return null;
  }
}

export function deleteSecret(ref: string): void {
  const db = getDb();
  db.run("DELETE FROM kv WHERE key = ?", [VAULT_PREFIX + ref]);
}

export function hasSecret(ref: string | undefined | null): boolean {
  if (!ref) return false;
  const db = getDb();
  const row = db.get<{ value: string }>("SELECT value FROM kv WHERE key = ?", [VAULT_PREFIX + ref]);
  return Boolean(row);
}

/** Test helper — wipe all vault entries. */
export function clearVault(): void {
  const db = getDb();
  db.run("DELETE FROM kv WHERE key LIKE ?", [VAULT_PREFIX + "%"]);
}
