const LOOPBACK_HOSTS = new Set(["localhost", "127.0.0.1", "::1", "[::1]"]);

const BLOCKED_METADATA_HOSTS = new Set([
  "169.254.169.254",
  "metadata.google.internal",
  "metadata.goog",
  "metadata",
  "fd00:ec2::254",
  "[fd00:ec2::254]",
  "0.0.0.0",
  "[::]",
  "::",
]);

export function extractHostname(hostHeader: string | null | undefined): string {
  if (!hostHeader) return "";
  const trimmed = hostHeader.trim().toLowerCase();
  if (!trimmed) return "";
  if (trimmed.startsWith("[")) {
    const end = trimmed.indexOf("]");
    return end > 0 ? trimmed.slice(0, end + 1) : trimmed;
  }
  const colonIdx = trimmed.indexOf(":");
  return colonIdx > 0 ? trimmed.slice(0, colonIdx) : trimmed;
}

export function isLoopbackHostname(hostname: string): boolean {
  const norm = hostname.trim().toLowerCase();
  return LOOPBACK_HOSTS.has(norm);
}

export function getAllowedHosts(): Set<string> {
  const allowed = new Set<string>(LOOPBACK_HOSTS);
  const extra = process.env.OPENMUSE_ALLOWED_HOSTS || "";
  for (const part of extra.split(",")) {
    const h = extractHostname(part);
    if (h) allowed.add(h);
  }
  return allowed;
}

function isBlockedIpv4(ip: string): boolean {
  const parts = ip.split(".").map((n) => Number(n));
  if (parts.length !== 4 || parts.some((n) => !Number.isInteger(n) || n < 0 || n > 255)) {
    return false;
  }
  const [a, b] = parts;
  // 0.0.0.0/8 (unspecified), 169.254.0.0/16 (link-local / cloud metadata), 100.64.0.0/10 (CGNAT)
  if (a === 0) return true;
  if (a === 169 && b === 254) return true;
  if (process.env.OPENMUSE_ALLOW_PRIVATE_URLS !== "true") {
    // 10.0.0.0/8, 172.16.0.0/12, 192.168.0.0/16
    if (a === 10) return true;
    if (a === 172 && b >= 16 && b <= 31) return true;
    if (a === 192 && b === 168) return true;
  }
  return false;
}

/**
 * Validates outbound HTTP(S) URLs for custom LLM / OpenClaw gateways to prevent SSRF
 * and credential leakage to cloud metadata or non-HTTPS endpoints.
 */
export function validateExternalUrl(
  rawUrl: string,
  options?: { allowLoopbackHttp?: boolean; fieldName?: string }
): string {
  const label = options?.fieldName || "URL";
  const trimmed = rawUrl.trim();
  if (!trimmed) {
    throw new Error(`${label} cannot be empty.`);
  }
  if (trimmed.length > 2048 || /[\r\n\0]/.test(trimmed)) {
    throw new Error(`${label} contains invalid characters.`);
  }

  let parsed: URL;
  try {
    parsed = new URL(trimmed);
  } catch {
    throw new Error(`${label} is not a valid URL.`);
  }

  if (parsed.username || parsed.password) {
    throw new Error(`${label} must not contain embedded credentials.`);
  }

  const host = parsed.hostname.toLowerCase();
  const loopback = isLoopbackHostname(host);

  if (parsed.protocol === "https:") {
    // allowed unless host is blocked below
  } else if (parsed.protocol === "http:" && options?.allowLoopbackHttp && loopback) {
    // local loopback HTTP allowed (e.g. local OpenClaw / Ollama / vLLM)
  } else {
    throw new Error(
      options?.allowLoopbackHttp
        ? `${label} must use https:// (or http:// on localhost/127.0.0.1 only).`
        : `${label} must use https://.`
    );
  }

  if (BLOCKED_METADATA_HOSTS.has(host)) {
    throw new Error(`${label} points to a blocked metadata or unspecified address.`);
  }

  // Reject IPv4-mapped IPv6 addresses targeting link-local/metadata/private space
  const unbracketed = host.replace(/^\[|\]$/g, "");
  if (unbracketed.startsWith("::ffff:")) {
    const mapped = unbracketed.slice(7);
    if (mapped.startsWith("169.254.") || mapped.startsWith("0.") || mapped.startsWith("a9fe:")) {
      throw new Error(`${label} points to a blocked IPv6-mapped address.`);
    }
    if (isBlockedIpv4(mapped)) {
      throw new Error(`${label} points to a blocked private or link-local IP address.`);
    }
  }
  if (unbracketed.startsWith("fe80:") || unbracketed.startsWith("fc") || unbracketed.startsWith("fd")) {
    if (process.env.OPENMUSE_ALLOW_PRIVATE_URLS !== "true" || unbracketed.startsWith("fe80:") || unbracketed === "fd00:ec2::254") {
      throw new Error(`${label} points to a blocked link-local or private IPv6 address.`);
    }
  }

  // Reject numeric/octal IPv4 obfuscation (e.g., http://2852039166/ or http://0251.0376.0251.0376/)
  if (/^\d+$/.test(unbracketed) || /^0x[0-9a-f]+$/i.test(unbracketed)) {
    throw new Error(`${label} uses a disallowed numeric IP host format.`);
  }

  if (!loopback && /^\d{1,3}(\.\d{1,3}){3}$/.test(unbracketed) && isBlockedIpv4(unbracketed)) {
    throw new Error(`${label} points to a blocked private or metadata IPv4 address.`);
  }

  return parsed.toString().replace(/\/$/, "");
}

/**
 * Allows only safe local `/assets/...` paths (without traversal) or validated `https://` URLs.
 */
export function validateSafeAssetUrl(rawUrl: string): string {
  const trimmed = rawUrl.trim();
  if (!trimmed || /[\r\n\0]/.test(trimmed)) {
    throw new Error("Invalid asset URL.");
  }
  if (trimmed.startsWith("/assets/")) {
    if (trimmed.includes("..") || trimmed.includes("\\")) {
      throw new Error("Invalid relative asset path.");
    }
    return trimmed;
  }
  return validateExternalUrl(trimmed, { allowLoopbackHttp: false, fieldName: "Asset URL" });
}

export function validateSafeHref(rawUrl: string | undefined | null): string {
  if (!rawUrl) return "#";
  const trimmed = rawUrl.trim();
  if (!trimmed || trimmed === "#") return "#";
  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol === "https:" || parsed.protocol === "http:") {
      return parsed.toString();
    }
  } catch {
    // fall through
  }
  return "#";
}

export function validateEnvKey(key: string): boolean {
  return /^[A-Z][A-Z0-9_]{1,63}$/.test(key);
}

export function sanitizeEnvValue(value: string): string {
  if (/[\r\n\0]/.test(value)) {
    throw new Error("Secret or configuration value must not contain newline or NUL characters.");
  }
  return value.trim();
}

export function validateVoiceId(voiceId: string): string {
  const trimmed = voiceId.trim();
  if (!/^[A-Za-z0-9_-]{8,64}$/.test(trimmed)) {
    throw new Error("Invalid voice ID format.");
  }
  return trimmed;
}

export function validateSlugOrId(value: string, fieldName: string, maxLen = 128): string {
  const trimmed = value.trim();
  if (!trimmed || trimmed.length > maxLen || !/^[A-Za-z0-9._-]+$/.test(trimmed)) {
    throw new Error(`Invalid ${fieldName}.`);
  }
  return trimmed;
}

export function validateEmailAddress(email: string): string {
  const trimmed = email.trim();
  if (
    !trimmed ||
    trimmed.length > 254 ||
    /[\r\n\0<>]/.test(trimmed) ||
    !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(trimmed)
  ) {
    throw new Error("Invalid recipient email address.");
  }
  return trimmed;
}

export function generateSecureToken(bytes = 32): string {
  const arr = new Uint8Array(bytes);
  globalThis.crypto.getRandomValues(arr);
  return Array.from(arr, (b) => b.toString(16).padStart(2, "0")).join("");
}

/**
 * Redacts common API key/token patterns before returning upstream errors to callers or logs.
 */
export function sanitizeErrorMessage(err: unknown): string {
  const raw = err instanceof Error ? err.message : String(err ?? "Unknown error");
  return raw
    .replace(/\b(vck|sk|am|ghp|gho|ghu|ghs|ghr|xoxb|xoxp)_[A-Za-z0-9_-]{10,}\b/g, "$1_[REDACTED]")
    .replace(/\bsk-[A-Za-z0-9_-]{10,}\b/g, "sk-[REDACTED]")
    .replace(/(Bearer\s+)[A-Za-z0-9._-]{10,}/gi, "$1[REDACTED]")
    .replace(/(xi-api-key["']?\s*[:=]\s*["']?)[^"',\s}]+/gi, "$1[REDACTED]")
    .slice(0, 600);
}
