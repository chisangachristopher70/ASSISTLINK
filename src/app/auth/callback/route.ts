import { NextResponse } from "next/server";
import { createServerClient } from "@supabase/ssr";
import { cookies } from "next/headers";
import { setSessionCookie } from "@/server/auth";
import { recordEvent } from "@/server/sessions";

export async function GET(request: Request) {
  const url = new URL(request.url);
  const code = url.searchParams.get("code");
  const next = url.searchParams.get("next") ?? "/dashboard";

  const supaUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const anon = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
  if (!supaUrl || !anon) {
    return NextResponse.redirect(new URL("/login?error=supabase_not_configured", url.origin));
  }

  const store = await cookies();
  const supabase = createServerClient(supaUrl, anon, {
    cookies: {
      getAll: () => store.getAll(),
      setAll: (list) => {
        for (const { name, value, options } of list) store.set(name, value, options);
      },
    },
  });

  if (!code) {
    return NextResponse.redirect(new URL("/login?error=missing_code", url.origin));
  }

  const { data, error } = await supabase.auth.exchangeCodeForSession(code);
  if (error || !data.session) {
    return NextResponse.redirect(new URL("/login?error=exchange_failed", url.origin));
  }

  const user = data.session.user;
  await setSessionCookie(
    {
      id: user.id,
      email: user.email ?? "",
      name: (user.user_metadata?.display_name as string) ?? user.email?.split("@")[0] ?? "AssistLink user",
    },
    {
      access_token: data.session.access_token,
      refresh_token: data.session.refresh_token,
      expires_at: data.session.expires_at,
    },
  );

  recordEvent({
    sessionId: null,
    actorId: user.id,
    actorLabel: (user.user_metadata?.display_name as string) ?? "User",
    type: "auth.sign_in",
    severity: "info",
    summary: "Signed in via magic link",
  });

  return NextResponse.redirect(new URL(next, url.origin));
}
