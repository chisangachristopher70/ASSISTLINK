import { createHash, randomBytes, randomInt, timingSafeEqual } from "node:crypto";

/**
 * Security primitives shared by both backends.
 */

/** Unambiguous alphabet (no 0/O/1/I) for codes spoken over the phone. */
const CODE_ALPHABET = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";

export function generateSessionCode(): string {
  let out = "";
  for (let i = 0; i < 8; i++) out += CODE_ALPHABET[randomInt(0, CODE_ALPHABET.length)];
  return `${out.slice(0, 4)}-${out.slice(4)}`;
}

export function normalizeCode(code: string): string {
  const cleaned = code.toUpperCase().replace(/[^A-Z0-9]/g, "");
  if (cleaned.length === 8) return `${cleaned.slice(0, 4)}-${cleaned.slice(4)}`;
  return cleaned;
}

export function randomId(prefix = ""): string {
  return prefix + randomBytes(12).toString("base64url");
}

export function sha256Hex(input: string | Buffer): string {
  return createHash("sha256").update(input).digest("hex");
}

/** Constant-time string comparison for hashes and codes. */
export function safeEqual(a: string, b: string): boolean {
  const ab = Buffer.from(a);
  const bb = Buffer.from(b);
  if (ab.length !== bb.length) return false;
  return timingSafeEqual(ab, bb);
}

/**
 * Hash chain for the security event log.
 *
 * Each event hash covers the previous hash, so a deleted or edited row breaks
 * verification downstream. This is tamper *evidence*, not an immutable ledger.
 */
export function chainHash(prevHash: string, payload: string): string {
  return sha256Hex(`${prevHash}\u0000${payload}`);
}

export const GENESIS_HASH = "0".repeat(64);

export function describeUserAgent(ua: string | null): string {
  if (!ua) return "Unknown client";
  const browser = /Firefox\//.test(ua)
    ? "Firefox"
    : /Edg\//.test(ua)
      ? "Edge"
      : /Chrome\//.test(ua)
        ? "Chrome"
        : /Safari\//.test(ua)
          ? "Safari"
          : null;
  const os = /Android/.test(ua)
    ? "Android"
    : /iPhone|iPad/.test(ua)
      ? "iOS"
      : /Mac OS X/.test(ua)
        ? "macOS"
        : /Windows/.test(ua)
          ? "Windows"
          : /Linux/.test(ua)
            ? "Linux"
            : null;
  if (browser && os) return `${browser} on ${os}`;
  return browser ?? os ?? "Unknown client";
}

export const SESSION_TTL_OPTIONS = [10, 15, 30, 60, 120] as const;
export const DEFAULT_TTL_MINUTES = 30;

export const MAX_FILE_BYTES = 25 * 1024 * 1024; // 25 MB

/** Executable/script extensions are never accepted, regardless of MIME. */
export const BLOCKED_EXTENSIONS = [
  "apk", "aab", "exe", "dll", "msi", "bat", "cmd", "com", "scr", "ps1", "psm1",
  "vbs", "vbe", "js", "mjs", "cjs", "jar", "sh", "bash", "zsh", "py", "rb",
  "pl", "php", "app", "dmg", "iso", "hta", "lnk", "reg",
];

export const ALLOWED_MIME_PREFIXES = [
  "image/",
  "text/plain",
  "text/csv",
  "application/pdf",
  "application/zip",
  "application/json",
  "video/mp4",
  "audio/mpeg",
];

export function validateFileCandidate(name: string, mime: string, size: number): string | null {
  const ext = name.split(".").pop()?.toLowerCase() ?? "";
  if (!name || name.length > 200) return "File name must be 1–200 characters.";
  if (/[\u0000-\u001f/\\]/.test(name)) return "File name contains invalid characters.";
  if (BLOCKED_EXTENSIONS.includes(ext))
    return `Executable and script files (.${ext}) are blocked by policy.`;
  if (size <= 0) return "File is empty.";
  if (size > MAX_FILE_BYTES) return "Files must be 25 MB or smaller.";
  const mimeOk =
    !mime ||
    mime === "application/octet-stream" ||
    ALLOWED_MIME_PREFIXES.some((prefix) =>
      prefix.endsWith("/") ? mime.startsWith(prefix) : mime === prefix,
    );
  if (!mimeOk) return `The type "${mime}" is not on the allowed list.`;
  return null;
}
