import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

import {
  extractHostname,
  generateSecureToken,
  isLoopbackHostname,
  sanitizeEnvValue,
  sanitizeErrorMessage,
  validateEmailAddress,
  validateEnvKey,
  validateExternalUrl,
  validateSafeAssetUrl,
  validateSafeHref,
  validateSlugOrId,
  validateVoiceId,
} from "../../src/lib/security.ts";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const repoRoot = path.resolve(__dirname, "../..");

test("validateExternalUrl allows HTTPS and loopback HTTP when enabled", () => {
  assert.equal(
    validateExternalUrl("https://ai-gateway.vercel.sh/v1/"),
    "https://ai-gateway.vercel.sh/v1"
  );
  assert.equal(
    validateExternalUrl("http://127.0.0.1:18789", { allowLoopbackHttp: true }),
    "http://127.0.0.1:18789"
  );
  assert.equal(
    validateExternalUrl("http://localhost:11434/v1/", { allowLoopbackHttp: true }),
    "http://localhost:11434/v1"
  );
});

test("validateExternalUrl blocks SSRF, metadata, private IPs, and non-HTTPS hosts", () => {
  const blocked = [
    "http://example.com/v1",
    "http://169.254.169.254/latest/meta-data/",
    "https://169.254.169.254/latest/meta-data/",
    "https://metadata.google.internal/computeMetadata/v1/",
    "https://[::ffff:169.254.169.254]/",
    "https://10.0.0.1/v1",
    "https://192.168.1.10/v1",
    "https://172.16.0.5/v1",
    "https://0.0.0.0/",
    "https://2852039166/",
    "https://user:pass@example.com/v1",
    "file:///etc/passwd",
    "javascript:alert(1)",
    "https://example.com/v1\r\nX-Injected: 1",
  ];
  for (const url of blocked) {
    assert.throws(
      () => validateExternalUrl(url, { allowLoopbackHttp: true }),
      `Expected URL to be blocked: ${url}`
    );
  }
});

test("validateSafeAssetUrl and validateSafeHref block traversal and script URLs", () => {
  assert.equal(
    validateSafeAssetUrl("/assets/design/companion-headshot.svg"),
    "/assets/design/companion-headshot.svg"
  );
  assert.throws(() => validateSafeAssetUrl("/assets/../.env.local"));
  assert.throws(() => validateSafeAssetUrl("javascript:alert(1)"));
  assert.throws(() => validateSafeAssetUrl("data:text/html,<script>alert(1)</script>"));

  assert.equal(validateSafeHref("https://example.com/news"), "https://example.com/news");
  assert.equal(validateSafeHref("javascript:alert(1)"), "#");
  assert.equal(validateSafeHref("vbscript:msgbox(1)"), "#");
});

test("env key and value validation prevent .env newline injection", () => {
  assert.equal(validateEnvKey("AI_GATEWAY_API_KEY"), true);
  assert.equal(validateEnvKey("bad-key"), false);
  assert.equal(validateEnvKey("1INVALID"), false);

  assert.equal(sanitizeEnvValue("  safe-value  "), "safe-value");
  assert.throws(() => sanitizeEnvValue("value\nNODE_OPTIONS=--require=/tmp/pwn.js"));
  assert.throws(() => sanitizeEnvValue("value\r\nOTHER=1"));
  assert.throws(() => sanitizeEnvValue("value\0null"));
});

test("sanitizeErrorMessage redacts common token formats", () => {
  const fakeMsg =
    "Upstream failed: Bearer tok_1234567890abcdef and vck_aaaaaaaaaaaaaaaaaaaa and sk-bbbbbbbbbbbbbbbbbbbb and am_cccccccccccccccccccc";
  const redacted = sanitizeErrorMessage(new Error(fakeMsg));
  assert.ok(!redacted.includes("tok_1234567890abcdef"));
  assert.ok(!redacted.includes("aaaaaaaaaaaaaaaaaaaa"));
  assert.ok(!redacted.includes("bbbbbbbbbbbbbbbbbbbb"));
  assert.ok(!redacted.includes("cccccccccccccccccccc"));
  assert.ok(redacted.includes("[REDACTED]"));
});

test("email, voice ID, slug, host, and secure token helpers behave safely", () => {
  assert.equal(validateEmailAddress("user@example.com"), "user@example.com");
  assert.throws(() => validateEmailAddress("user@example.com\r\nBcc: evil@example.com"));
  assert.throws(() => validateEmailAddress("not-an-email"));

  assert.equal(validateVoiceId("JBFqnCBsd6RMkjVDRZzb"), "JBFqnCBsd6RMkjVDRZzb");
  assert.throws(() => validateVoiceId("../admin"));

  assert.equal(validateSlugOrId("openmomo-agent-vm", "id"), "openmomo-agent-vm");
  assert.throws(() => validateSlugOrId("bad;rm -rf /", "id"));

  assert.equal(extractHostname("localhost:3000"), "localhost");
  assert.equal(extractHostname("[::1]:3000"), "[::1]");
  assert.equal(isLoopbackHostname("127.0.0.1"), true);
  assert.equal(isLoopbackHostname("evil.example"), false);

  const t1 = generateSecureToken(32);
  const t2 = generateSecureToken(32);
  assert.equal(t1.length, 64);
  assert.notEqual(t1, t2);
});

test("direct dependencies in package.json are strictly pinned and synced with pnpm-lock.yaml", () => {
  const pkg = JSON.parse(fs.readFileSync(path.join(repoRoot, "package.json"), "utf8"));
  const lock = fs.readFileSync(path.join(repoRoot, "pnpm-lock.yaml"), "utf8");
  const deps = { ...pkg.dependencies, ...pkg.devDependencies };

  for (const [name, version] of Object.entries(deps)) {
    assert.ok(
      version !== "latest" && !version.startsWith("^") && !version.startsWith("~"),
      `Dependency ${name} should be strictly pinned, got ${version}`
    );
    const escaped = name.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
    const re = new RegExp(
      `(?:'${escaped}'|${escaped}):\\n\\s+specifier:\\s*([^\\n]+)\\n\\s+version:\\s*([^\\n]+)`
    );
    const match = lock.match(re);
    assert.ok(match, `${name} must exist in pnpm-lock.yaml importers`);
    assert.equal(match[1].trim(), version, `${name} lockfile specifier must match package.json`);
    assert.equal(
      match[2].trim().split("(")[0],
      version,
      `${name} lockfile resolved version must match package.json`
    );
  }
});
