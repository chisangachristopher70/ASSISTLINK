"use client";

import { useActionState, useState } from "react";
import Link from "next/link";
import { ArrowRight, KeyRound, Mail, ShieldCheck, Smartphone } from "lucide-react";
import { Logo } from "@/components/brand";
import { Button } from "@/components/ui/button";
import { FieldError, Input, Label } from "@/components/ui/field";
import { demoSignIn, magicLink, passwordSignIn, signUp, type ActionState } from "@/app/actions/auth";

const initial: ActionState = {};

const demoAccounts = [
  { email: "owner@assistlink.app", name: "Amara Banda", label: "Device owner" },
  { email: "agent@assistlink.app", name: "Daniel Phiri", label: "Support agent" },
];

export function LoginForm({ mode, next = "" }: { mode: "supabase" | "memory"; next?: string }) {
  const [tab, setTab] = useState<"signin" | "signup">("signin");
  const [demo, demoAction, demoPending] = useActionState(demoSignIn, initial);
  const [pass, passAction, passPending] = useActionState(passwordSignIn, initial);
  const [magic, magicAction, magicPending] = useActionState(magicLink, initial);
  const [up, upAction, upPending] = useActionState(signUp, initial);
  const [email, setEmail] = useState("owner@assistlink.app");
  const [name, setName] = useState("Amara Banda");

  const isDemo = mode === "memory";

  return (
    <div className="relative z-10 grid w-full max-w-4xl gap-6 lg:grid-cols-[1.05fr_1fr]">
      <div className="hidden flex-col justify-between rounded-3xl border border-white/[0.07] bg-ink-900/60 p-8 lg:flex">
        <Logo />
        <div className="space-y-6">
          <h1 className="text-balance-tight text-3xl font-semibold leading-tight tracking-tight text-white">
            Help someone see and solve it — without handing over their phone.
          </h1>
          <p className="text-sm leading-relaxed text-slate-400">
            AssistLink pairs an Android screen-share session with a live support console.
            Every capture, every tap and every file needs the device owner&apos;s
            approval, and each step is written to a tamper-evident audit chain.
          </p>
          <ul className="space-y-3 text-[13px] text-slate-300">
            {[
              { icon: ShieldCheck, text: "Consent required per capability, per session" },
              { icon: Smartphone, text: "MediaProjection + AccessibilityService, never bypassed" },
              { icon: KeyRound, text: "Temporary codes, automatic expiry, instant disconnect" },
            ].map(({ icon: Icon, text }) => (
              <li key={text} className="flex items-start gap-3">
                <span className="mt-0.5 rounded-lg border border-brand-400/20 bg-brand-400/10 p-1.5 text-brand-300">
                  <Icon className="size-3.5" />
                </span>
                {text}
              </li>
            ))}
          </ul>
        </div>
        <p className="text-[11px] leading-relaxed text-slate-600">
          AssistLink does not bypass Android security or permission dialogs. Screen and input
          features require the companion app and on-device approval.
        </p>
      </div>

      <div className="rounded-3xl border border-white/[0.08] bg-ink-900/80 p-6 shadow-2xl backdrop-blur-xl sm:p-8">
        <div className="mb-6 lg:hidden">
          <Logo />
        </div>
        <div className="mb-6">
          <h2 className="text-xl font-semibold tracking-tight text-white">
            {tab === "signin" ? "Sign in to AssistLink" : "Create your account"}
          </h2>
          <p className="mt-1 text-[13px] text-slate-500">
            {isDemo
              ? "This deployment runs the isolated demo backend."
              : "Secure sign-in with Supabase Auth."}
          </p>
        </div>

        {isDemo ? (
          <div className="mb-5 rounded-xl border border-amber-400/20 bg-amber-400/[0.06] px-3.5 py-3 text-[12px] leading-relaxed text-amber-200/90">
            <strong className="font-semibold text-amber-100">Demo mode.</strong> Sessions, files
            and audit events live in this deployment&apos;s own store and disappear on restart.
            Screen sharing is real browser WebRTC; Android controls require the companion app.
          </div>
        ) : null}

        {isDemo ? (
          <form action={demoAction} className="space-y-4">
            <input type="hidden" name="next" value={next} />
            <div>
              <Label htmlFor="email">Email</Label>
              <Input
                id="email"
                name="email"
                type="email"
                autoComplete="email"
                required
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="you@example.com"
              />
            </div>
            <div>
              <Label htmlFor="name" hint="Shown to the other participant">
                Display name
              </Label>
              <Input
                id="name"
                name="name"
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="Your name"
              />
            </div>
            <FieldError>{demo.error}</FieldError>
            <Button type="submit" size="lg" className="w-full" loading={demoPending}>
              Continue to dashboard <ArrowRight className="size-4" />
            </Button>
          </form>
        ) : (
          <>
            <div className="mb-4 flex rounded-xl border border-white/[0.08] bg-ink-950/60 p-1 text-[13px]">
              {(["signin", "signup"] as const).map((key) => (
                <button
                  key={key}
                  type="button"
                  onClick={() => setTab(key)}
                  className={`flex-1 rounded-lg px-3 py-1.5 font-medium transition ${
                    tab === key ? "bg-white/[0.08] text-white" : "text-slate-500 hover:text-slate-300"
                  }`}
                >
                  {key === "signin" ? "Sign in" : "Sign up"}
                </button>
              ))}
            </div>

            {tab === "signin" ? (
              <div className="space-y-5">
                <form action={passAction} className="space-y-4">
                  <input type="hidden" name="next" value={next} />
                  <div>
                    <Label htmlFor="email">Email</Label>
                    <Input id="email" name="email" type="email" required autoComplete="email" placeholder="you@example.com" />
                  </div>
                  <div>
                    <Label htmlFor="password">Password</Label>
                    <Input id="password" name="password" type="password" required autoComplete="current-password" placeholder="••••••••" />
                  </div>
                  <FieldError>{pass.error}</FieldError>
                  <Button type="submit" size="lg" className="w-full" loading={passPending}>
                    Sign in
                  </Button>
                </form>

                <div className="flex items-center gap-3 text-[11px] uppercase tracking-widest text-slate-600">
                  <span className="h-px flex-1 bg-white/[0.08]" /> or <span className="h-px flex-1 bg-white/[0.08]" />
                </div>

                <form
                  action={magicAction}
                  className="space-y-3"
                  onSubmit={(e) => {
                    const el = e.currentTarget.querySelector<HTMLInputElement>('input[name="origin"]');
                    if (el) el.value = window.location.origin;
                  }}
                >
                  <input type="hidden" name="origin" defaultValue="" />
                  <div>
                    <Label htmlFor="magic-email" hint="No password needed">
                      Email magic link
                    </Label>
                    <Input id="magic-email" name="email" type="email" required placeholder="you@example.com" />
                  </div>
                  <Button variant="secondary" type="submit" className="w-full" loading={magicPending} icon={<Mail className="size-4" />}>
                    Send magic link
                  </Button>
                  {magic.message ? <p className="text-xs text-emerald-300">{magic.message}</p> : null}
                  <FieldError>{magic.error}</FieldError>
                </form>
              </div>
            ) : (
              <form action={upAction} className="space-y-4">
                <input type="hidden" name="next" value={next} />
                <div>
                  <Label htmlFor="up-name">Display name</Label>
                  <Input id="up-name" name="name" required placeholder="Your name" />
                </div>
                <div>
                  <Label htmlFor="up-email">Email</Label>
                  <Input id="up-email" name="email" type="email" required autoComplete="email" placeholder="you@example.com" />
                </div>
                <div>
                  <Label htmlFor="up-password" hint="Min. 8 characters">
                    Password
                  </Label>
                  <Input id="up-password" name="password" type="password" required autoComplete="new-password" />
                </div>
                <FieldError>{up.error}</FieldError>
                {up.message ? <p className="text-xs text-emerald-300">{up.message}</p> : null}
                <Button type="submit" size="lg" className="w-full" loading={upPending}>
                  Create account
                </Button>
              </form>
            )}
          </>
        )}

        {isDemo ? (
          <div className="mt-6 border-t border-white/[0.06] pt-5">
            <p className="mb-2.5 text-[11px] font-semibold uppercase tracking-[0.14em] text-slate-500">
              Demo personas
            </p>
            <div className="grid grid-cols-2 gap-2">
              {demoAccounts.map((account) => (
                <button
                  key={account.email}
                  type="button"
                  onClick={() => {
                    setEmail(account.email);
                    setName(account.name);
                  }}
                  className="rounded-xl border border-white/[0.07] bg-white/[0.02] px-3 py-2 text-left transition hover:border-brand-400/40 hover:bg-brand-400/[0.05]"
                >
                  <div className="text-[12px] font-medium text-slate-200">{account.name}</div>
                  <div className="text-[11px] text-slate-500">{account.label}</div>
                </button>
              ))}
            </div>
            <p className="mt-3 text-[11px] leading-relaxed text-slate-600">
              Sign in as both personas in two browsers to complete a session end to end.
            </p>
          </div>
        ) : null}

        <p className="mt-6 text-center text-[11px] text-slate-600">
          <Link href="/security" className="hover:text-slate-400">
            Security &amp; privacy commitments
          </Link>
          <span className="mx-2">·</span>
          <Link href="/how-it-works" className="hover:text-slate-400">
            How sessions work
          </Link>
        </p>
      </div>
    </div>
  );
}
