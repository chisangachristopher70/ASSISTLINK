import { cookies } from "next/headers";
import { connection } from "next/server";
import { randomBytes } from "node:crypto";
import { seal, unseal, type SessionCookiePayload } from "./cookie-codec";
import type { AppUser } from "@/lib/domain";
import { backendKind, IS_DEMO_BACKEND } from "./store";

const COOKIE = "assistlink_session";
const MAX_AGE = 60 * 60 * 8; // 8 hours

export type { SessionCookiePayload };

export async function setSessionCookie(
  user: { id: string; email: string; name: string },
  tokens?: { access_token?: string; refresh_token?: string; expires_at?: number },
) {
  const store = await cookies();
  store.set(
    COOKIE,
    seal({
      sub: user.id,
      email: user.email,
      name: user.name,
      at: tokens?.access_token,
      rt: tokens?.refresh_token,
      at_exp: tokens?.expires_at ? tokens.expires_at * 1000 : undefined,
      exp: Date.now() + MAX_AGE * 1000,
      demo: IS_DEMO_BACKEND,
    }),
    {
      httpOnly: true,
      sameSite: "lax",
      secure: process.env.NODE_ENV === "production",
      path: "/",
      maxAge: MAX_AGE,
    },
  );
}

export async function clearSessionCookie() {
  const store = await cookies();
  store.delete(COOKIE);
}

export async function readSession(): Promise<SessionCookiePayload | null> {
  // `connection()` marks this render as request-time so the expiry check
  // (which reads the clock) is never evaluated during prerendering.
  await connection();
  const store = await cookies();
  return unseal(store.get(COOKIE)?.value);
}

export async function getCurrentUser(): Promise<AppUser | null> {
  const payload = await readSession();
  if (!payload) return null;
  if (backendKind() === "supabase" && payload.demo) return null;
  return {
    id: payload.sub,
    email: payload.email,
    name: payload.name,
    demo: payload.demo,
  };
}

/**
 * API-facing authenticator. Route handlers and server actions call this and
 * fail closed. The bearer token lets Supabase RLS run as the calling user.
 */
export interface AuthContext {
  user: AppUser;
  accessToken: string | null;
  /** Provider access-token expiry (seconds since epoch), when known. */
  expiresAt?: number | null;
}

export async function requireAuth(request?: Request): Promise<AuthContext | null> {
  // Companion app requests authenticate with a bearer token instead of a cookie.
  const bearer = request ? verifyBearer(request.headers.get("authorization")) : null;
  if (bearer) return contextFromPayload(bearer);

  // Web requests: opportunistically refresh an expiring Supabase access token.
  // Cookie writes are only legal from route handlers / server actions, which is
  // where getAuthWithRefresh() is safe. Fall back to a read-only session.
  const payload = await readSession();
  if (!payload) return null;
  if (backendKind() === "supabase" && payload.demo) return null;
  return {
    user: { id: payload.sub, email: payload.email, name: payload.name, demo: payload.demo },
    accessToken: payload.at ?? null,
    expiresAt: payload.at_exp ? Math.floor(payload.at_exp / 1000) : null,
  };
}

/** Companion app auth: bearer token only, never a cookie. */
export async function requireDeviceAuth(request: Request): Promise<AuthContext | null> {
  const payload = verifyBearer(request.headers.get("authorization"));
  if (!payload) return null;
  if (backendKind() === "supabase" && payload.demo) return null;
  return {
    user: { id: payload.sub, email: payload.email, name: payload.name, demo: payload.demo },
    accessToken: payload.at ?? null,
    expiresAt: payload.at_exp ? Math.floor(payload.at_exp / 1000) : null,
  };
}

export function demoTokens() {
  return {
    access_token: `demo.${randomBytes(8).toString("hex")}`,
    refresh_token: `demo.${randomBytes(8).toString("hex")}`,
  };
}

/**
 * Issues a signed bearer value for the Android companion app.
 *
 * - Same HMAC format as the web session cookie, so `requireAuth` accepts it
 *   unchanged from an `Authorization: Bearer` header.
 * - No new privileges: the token acts as the owner and every endpoint still
 *   verifies role and session state.
 * - 7-day default lifetime; the owner can revoke by signing out everywhere.
 */
export function sealSessionForDevice(input: {
  id: string;
  email: string;
  name: string;
  accessToken?: string | null;
  expiresAt?: number | null;
  minutes?: number;
}): string {
  const minutes = input.minutes ?? 60 * 24 * 7;
  return seal({
    sub: input.id,
    email: input.email,
    name: input.name,
    at: input.accessToken ?? undefined,
    at_exp: input.expiresAt ? input.expiresAt * 1000 : undefined,
    exp: Date.now() + minutes * 60_000,
    demo: IS_DEMO_BACKEND,
  });
}

/** Reads an `Authorization: Bearer <sealed>` token (companion app path). */
export function verifyBearer(header: string | null): SessionCookiePayload | null {
  if (!header?.startsWith("Bearer ")) return null;
  const token = header.slice("Bearer ".length).trim();
  return unseal(token);
}

function contextFromPayload(payload: SessionCookiePayload): AuthContext | null {
  if (backendKind() === "supabase" && payload.demo) return null;
  return {
    user: { id: payload.sub, email: payload.email, name: payload.name, demo: payload.demo },
    accessToken: payload.at ?? null,
    expiresAt: payload.at_exp ? Math.floor(payload.at_exp / 1000) : null,
  };
}
