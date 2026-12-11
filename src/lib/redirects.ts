/**
 * Only same-origin absolute paths may be used as a post-login destination.
 * Anything else (protocol-relative, absolute URLs, backslash tricks, control
 * characters) becomes /dashboard so `?next=` cannot be used as an open redirect.
 */
export function safeNext(raw: unknown): string {
  if (typeof raw !== "string" || raw.length === 0) return "/dashboard";
  if (!raw.startsWith("/")) return "/dashboard";
  if (raw.startsWith("//") || raw.startsWith("/\\")) return "/dashboard";
  if (raw.includes("\\") || raw.includes("://")) return "/dashboard";
  // Reject control characters / whitespace-only destinations.
  if (/[\u0000-\u001f\u007f\s]/.test(raw)) return "/dashboard";
  return raw.slice(0, 300);
}
