import { cookies } from "next/headers";
import { createClient } from "@supabase/supabase-js";
import { seal, unseal } from "./cookie-codec";

/**
 * Access tokens from Supabase expire after ~1 hour. The signed cookie carries
 * the refresh token, so route handlers can mint a fresh access token when it is
 * close to expiring and rewrite the cookie — without a re-login.
 *
 * Only call this from places where cookie writes are legal (route handlers,
 * server actions). Server Components read the cookie without mutation.
 */

const COOKIE = "assistlink_session";
const REFRESH_SKEW_MS = 60_000;

export interface RefreshedAuth {
  userId: string;
  email: string;
  name: string;
  demo: boolean;
  accessToken: string | null;
}

export async function getAuthWithRefresh(): Promise<RefreshedAuth | null> {
  const store = await cookies();
  const payload = unseal(store.get(COOKIE)?.value);
  if (!payload) return null;

  const base: RefreshedAuth = {
    userId: payload.sub,
    email: payload.email,
    name: payload.name,
    demo: payload.demo,
    accessToken: payload.at ?? null,
  };

  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const anon = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
  const stale = payload.at_exp ? payload.at_exp - Date.now() < REFRESH_SKEW_MS : false;
  if (!url || !anon || !payload.rt || !stale) return base;

  try {
    const client = createClient(url, anon, {
      auth: { persistSession: false, autoRefreshToken: false },
    });
    const { data, error } = await client.auth.refreshSession({ refresh_token: payload.rt });
    if (error || !data.session) return null;

    store.set(
      COOKIE,
      seal({
        ...payload,
        at: data.session.access_token,
        rt: data.session.refresh_token,
        at_exp: (data.session.expires_at ?? 0) * 1000,
      }),
      {
        httpOnly: true,
        sameSite: "lax",
        secure: process.env.NODE_ENV === "production",
        path: "/",
        maxAge: 60 * 60 * 8,
      },
    );
    return { ...base, accessToken: data.session.access_token };
  } catch {
    return null;
  }
}
