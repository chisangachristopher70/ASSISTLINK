import { createHmac, timingSafeEqual } from "node:crypto";

/**
 * Pure cookie codec shared by auth and refresh paths. No Next.js imports, so
 * it is safe to unit test in isolation.
 */

export interface SessionCookiePayload {
  /** Demo backend: user id. Supabase backend: user id (same value). */
  sub: string;
  email: string;
  name: string;
  /** Bearer token used for Supabase API calls (provider access token). */
  at?: string;
  rt?: string;
  /** Provider access token expiry (ms epoch) for proactive refresh. */
  at_exp?: number;
  exp: number;
  demo: boolean;
}

function secret(): string {
  return (
    process.env.ASSISTLINK_SECRET ??
    process.env.SUPABASE_SERVICE_ROLE_KEY ??
    "assistlink-dev-only-secret-change-me"
  );
}

export function sign(data: string): string {
  return createHmac("sha256", secret()).update(data).digest("base64url");
}

export function seal(payload: SessionCookiePayload): string {
  const body = Buffer.from(JSON.stringify(payload)).toString("base64url");
  return `${body}.${sign(body)}`;
}

export function unseal(raw: string | undefined): SessionCookiePayload | null {
  if (!raw) return null;
  const [body, mac] = raw.split(".");
  if (!body || !mac) return null;
  const expected = sign(body);
  const a = Buffer.from(mac);
  const b = Buffer.from(expected);
  if (a.length !== b.length || !timingSafeEqual(a, b)) return null;
  try {
    const payload = JSON.parse(Buffer.from(body, "base64url").toString()) as SessionCookiePayload;
    if (!payload.exp || payload.exp < Date.now()) return null;
    return payload;
  } catch {
    return null;
  }
}
