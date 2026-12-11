"use server";

import { redirect } from "next/navigation";
import { z } from "zod";
import { serverSupabase } from "@/lib/supabase/server";
import {
  clearSessionCookie,
  demoTokens,
  getCurrentUser,
  setSessionCookie,
} from "@/server/auth";
import { backendKind } from "@/server/store";
import { recordEvent } from "@/server/sessions";
import { safeNext } from "@/lib/redirects";

const emailSchema = z.string().trim().toLowerCase().email("Enter a valid email address.");

export type ActionState = { error?: string; message?: string; ok?: boolean };


function demoName(email: string) {
  const local = email.split("@")[0] ?? "user";
  return local
    .split(/[._-]+/)
    .filter(Boolean)
    .map((p) => p[0]?.toUpperCase() + p.slice(1))
    .join(" ")
    .slice(0, 60) || "AssistLink user";
}

/** Demo-mode sign in: no email round trip, clearly labelled in the UI. */
export async function demoSignIn(_prev: ActionState, formData: FormData): Promise<ActionState> {
  if (backendKind() === "supabase") {
    return { error: "Demo sign-in is only available before Supabase is configured." };
  }
  const parsed = emailSchema.safeParse(formData.get("email"));
  if (!parsed.success) return { error: parsed.error.issues[0]?.message };
  const email = parsed.data;
  const name = String(formData.get("name") ?? "").trim() || demoName(email);
  const id = `demo_${Buffer.from(email).toString("base64url").slice(0, 22)}`;

  await setSessionCookie({ id, email, name }, demoTokens());
  recordEvent({
    sessionId: null,
    actorId: id,
    actorLabel: name,
    type: "auth.sign_in",
    severity: "info",
    summary: "Signed in to the local demo backend",
  });
  redirect(safeNext(formData.get("next")));
}

/** Production sign-in: sends a Supabase magic link. */
export async function magicLink(_prev: ActionState, formData: FormData): Promise<ActionState> {
  const parsed = emailSchema.safeParse(formData.get("email"));
  if (!parsed.success) return { error: parsed.error.issues[0]?.message };
  const supabase = await serverSupabase();
  if (!supabase) return { error: "Supabase is not configured for this deployment." };

  const origin = String(formData.get("origin") ?? "");
  const { error } = await supabase.auth.signInWithOtp({
    email: parsed.data,
    options: { emailRedirectTo: `${origin}/auth/callback?next=/dashboard` },
  });
  if (error) return { error: error.message };
  return { ok: true, message: `Magic link sent to ${parsed.data}. Check your inbox.` };
}

export async function passwordSignIn(_prev: ActionState, formData: FormData): Promise<ActionState> {
  const parsed = emailSchema.safeParse(formData.get("email"));
  const password = String(formData.get("password") ?? "");
  if (!parsed.success) return { error: parsed.error.issues[0]?.message };
  if (password.length < 8) return { error: "Password must be at least 8 characters." };
  const supabase = await serverSupabase();
  if (!supabase) return { error: "Supabase is not configured for this deployment." };

  const { data, error } = await supabase.auth.signInWithPassword({
    email: parsed.data,
    password,
  });
  if (error) return { error: error.message };
  const user = data.user!;
  await setSessionCookie(
    {
      id: user.id,
      email: user.email ?? parsed.data,
      name: (user.user_metadata?.display_name as string) ?? demoName(user.email ?? parsed.data),
    },
    {
      access_token: data.session?.access_token,
      refresh_token: data.session?.refresh_token,
      expires_at: data.session?.expires_at,
    },
  );
  redirect(safeNext(formData.get("next")));
}

export async function signUp(_prev: ActionState, formData: FormData): Promise<ActionState> {
  const parsed = emailSchema.safeParse(formData.get("email"));
  const password = String(formData.get("password") ?? "");
  const name = String(formData.get("name") ?? "").trim();
  if (!parsed.success) return { error: parsed.error.issues[0]?.message };
  if (password.length < 8) return { error: "Password must be at least 8 characters." };
  const supabase = await serverSupabase();
  if (!supabase) return { error: "Supabase is not configured for this deployment." };

  const { error } = await supabase.auth.signUp({
    email: parsed.data,
    password,
    options: { data: { display_name: name || demoName(parsed.data) } },
  });
  if (error) return { error: error.message };
  return {
    ok: true,
    message: "Account created. Check your email to confirm, then sign in.",
  };
}

export async function signOut() {
  const supabase = await serverSupabase();
  if (supabase) await supabase.auth.signOut().catch(() => {});
  const user = await getCurrentUser();
  if (user) {
    recordEvent({
      sessionId: null,
      actorId: user.id,
      actorLabel: user.name,
      type: "auth.sign_out",
      severity: "info",
      summary: "Signed out",
    });
  }
  await clearSessionCookie();
  redirect("/login");
}
