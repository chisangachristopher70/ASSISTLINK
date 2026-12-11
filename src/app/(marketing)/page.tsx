import Link from "next/link";
import {
  ArrowRight,
  Check,
  Fingerprint,
  KeyRound,
  Lock,
  MonitorPlay,
  MousePointerClick,
  ShieldCheck,
  Smartphone,
  Timer,
  Upload,
  X,
} from "lucide-react";
import { Logo } from "@/components/brand";
import { LinkButton } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { HeroPreview } from "@/components/marketing/hero-preview";
import { MILESTONES } from "@/lib/platform";
import { getCurrentUser } from "@/server/auth";
import { Suspense } from "react";

export default function LandingPage() {
  return (
    <div className="relative overflow-hidden">
      <SiteHeader />
      <main>
        <Hero />
        <TrustStrip />
        <CapabilitySection />
        <HowItWorks />
        <Honesty />
        <Milestones />
        <CTA />
      </main>
      <SiteFooter />
    </div>
  );
}

function SiteHeader() {
  return (
    <header className="sticky top-0 z-40 border-b border-white/[0.06] bg-ink-950/70 backdrop-blur-xl">
      <div className="mx-auto flex h-16 max-w-7xl items-center justify-between px-4 sm:px-6">
        <Logo />
        <nav className="hidden items-center gap-7 text-[13px] text-slate-400 md:flex">
          <a href="#capabilities" className="transition hover:text-white">Capabilities</a>
          <a href="#how" className="transition hover:text-white">How it works</a>
          <Link href="/how-it-works" className="transition hover:text-white">Android limits</Link>
          <Link href="/android" className="transition hover:text-white">Companion app</Link>
          <Link href="/security" className="transition hover:text-white">Security</Link>
        </nav>
        <Suspense
          fallback={
            <div className="flex items-center gap-2">
              <span className="h-8 w-16 animate-pulse rounded-xl bg-white/[0.04]" />
              <span className="h-8 w-28 animate-pulse rounded-xl bg-white/[0.06]" />
            </div>
          }
        >
          <HeaderAccount />
        </Suspense>
      </div>
    </header>
  );
}

async function HeaderAccount() {
  const user = await getCurrentUser();
  return (
    <div className="flex items-center gap-2">
      {user ? (
        <LinkButton href="/dashboard" size="sm">
          Open console <ArrowRight className="size-3.5" />
        </LinkButton>
      ) : (
        <>
          <LinkButton href="/login" variant="ghost" size="sm">
            Sign in
          </LinkButton>
          <LinkButton href="/login" size="sm">
            Start a session <ArrowRight className="size-3.5" />
          </LinkButton>
        </>
      )}
    </div>
  );
}

function Hero() {
  return (
    <section className="relative">
      <div className="pointer-events-none absolute inset-0 grid-noise opacity-50 [mask-image:radial-gradient(ellipse_at_top,black,transparent_72%)]" />
      <div className="pointer-events-none absolute -top-32 left-1/2 h-[520px] w-[900px] -translate-x-1/2 rounded-full bg-brand-500/[0.12] blur-[130px]" />
      <div className="relative mx-auto grid max-w-7xl gap-12 px-4 pb-20 pt-16 sm:px-6 lg:grid-cols-[1.05fr_1fr] lg:items-center lg:pt-24">
        <div className="animate-fade-up">
          <Badge tone="brand" className="mb-5">
            <Fingerprint className="size-3" /> Consent-first remote support
          </Badge>
          <h1 className="text-balance-tight text-4xl font-semibold leading-[1.08] tracking-tight text-white sm:text-5xl lg:text-[3.4rem]">
            Help someone fix their phone.
            <span className="block bg-gradient-to-r from-brand-200 via-brand-300 to-teal-200 bg-clip-text text-transparent">
              Without taking control of it.
            </span>
          </h1>
          <p className="mt-5 max-w-xl text-[15px] leading-relaxed text-slate-400">
            AssistLink pairs an Android screen share with a live support console. Temporary
            session codes, per-capability consent, encrypted WebRTC media, and a tamper-evident
            audit chain — with an honest boundary around what Android actually permits.
          </p>
          <div className="mt-7 flex flex-wrap items-center gap-3">
            <LinkButton href="/login" size="lg">
              Start a support session <ArrowRight className="size-4" />
            </LinkButton>
            <LinkButton href="/how-it-works" variant="secondary" size="lg">
              See what Android allows
            </LinkButton>
          </div>
          <dl className="mt-10 grid max-w-lg grid-cols-3 gap-4 border-t border-white/[0.06] pt-6">
            {[
              { value: "8-char", label: "Temporary codes" },
              { value: "5–120 min", label: "Hard expiry window" },
              { value: "Per-capability", label: "Consent scope" },
            ].map((stat) => (
              <div key={stat.label}>
                <dt className="text-[13px] font-semibold text-white">{stat.value}</dt>
                <dd className="mt-0.5 text-[11px] leading-snug text-slate-500">{stat.label}</dd>
              </div>
            ))}
          </dl>
        </div>
        <div className="animate-fade-up lg:justify-self-end">
          <HeroPreview />
        </div>
      </div>
    </section>
  );
}

function TrustStrip() {
  const items = [
    "MediaProjection consent, always",
    "AccessibilityService opt-in",
    "DTLS-SRTP encrypted media",
    "RLS on every table",
  ];
  return (
    <div className="border-y border-white/[0.06] bg-ink-900/40">
      <div className="mx-auto flex max-w-7xl flex-wrap items-center justify-center gap-x-8 gap-y-3 px-4 py-4 text-[11px] font-medium uppercase tracking-[0.14em] text-slate-500 sm:px-6">
        {items.map((item) => (
          <span key={item} className="inline-flex items-center gap-2">
            <Check className="size-3 text-brand-400" /> {item}
          </span>
        ))}
      </div>
    </div>
  );
}

const capabilities = [
  {
    icon: MonitorPlay,
    title: "Screen viewing",
    body: "The owner shares via Android MediaProjection — through a foreground service with a permanent, visible notification. The browser demo uses standard WebRTC getDisplayMedia.",
    points: ["Owner approves every session", "Stop control always visible", "FLAG_SECURE surfaces stay blank"],
    tone: "brand",
  },
  {
    icon: MousePointerClick,
    title: "Input assistance",
    body: "Gestures are delivered by the companion app's AccessibilityService, which the owner enables in Android Settings and approves per session.",
    points: ["Cannot accept permission dialogs", "No locked-device control", "Pause or revoke instantly"],
    tone: "amber",
  },
  {
    icon: Upload,
    title: "File exchange",
    body: "Either participant can offer a file. Bytes are released only after the recipient approves, with type and size validation on both ends.",
    points: ["25 MB limit per file", "Executables blocked", "SHA-256 recorded in the audit chain"],
    tone: "emerald",
  },
  {
    icon: KeyRound,
    title: "Secure sessions",
    body: "Codes are short-lived and single-room. Both participants are identified before consent. Session history and security events are retained for review.",
    points: ["Automatic expiry", "Immediate disconnect", "Tamper-evident event hashes"],
    tone: "slate",
  },
];

function CapabilitySection() {
  return (
    <section id="capabilities" className="mx-auto max-w-7xl px-4 py-20 sm:px-6">
      <div className="max-w-2xl">
        <p className="text-[11px] font-semibold uppercase tracking-[0.18em] text-brand-400">
          What the platform does
        </p>
        <h2 className="mt-3 text-balance-tight text-3xl font-semibold tracking-tight text-white sm:text-4xl">
          Four capabilities. Four separate permissions.
        </h2>
        <p className="mt-3 text-[14px] leading-relaxed text-slate-400">
          Seeing a screen never implies permission to touch it, and neither implies permission to
          send files. AssistLink asks for exactly the capability a session needs, and the device
          owner can revoke any one of them without ending the rest.
        </p>
      </div>
      <div className="mt-10 grid gap-4 md:grid-cols-2">
        {capabilities.map(({ icon: Icon, title, body, points, tone }) => (
          <div
            key={title}
            className="group relative overflow-hidden rounded-2xl border border-white/[0.07] bg-ink-900/60 p-6 transition hover:border-white/[0.14]"
          >
            <div
              className={`mb-4 inline-flex rounded-xl border p-2.5 ${
                tone === "brand"
                  ? "border-brand-400/25 bg-brand-400/10 text-brand-300"
                  : tone === "amber"
                    ? "border-amber-400/25 bg-amber-400/10 text-amber-300"
                    : tone === "emerald"
                      ? "border-emerald-400/25 bg-emerald-400/10 text-emerald-300"
                      : "border-white/10 bg-white/[0.04] text-slate-300"
              }`}
            >
              <Icon className="size-5" />
            </div>
            <h3 className="text-[15px] font-semibold text-white">{title}</h3>
            <p className="mt-1.5 text-[13px] leading-relaxed text-slate-400">{body}</p>
            <ul className="mt-4 space-y-1.5">
              {points.map((point) => (
                <li key={point} className="flex items-start gap-2 text-[12px] text-slate-500">
                  <Check className="mt-0.5 size-3 shrink-0 text-brand-400/70" /> {point}
                </li>
              ))}
            </ul>
          </div>
        ))}
      </div>
    </section>
  );
}

const steps = [
  {
    n: "01",
    title: "Generate a code",
    body: "The device owner or support agent creates a session with a lifetime and the capabilities it may request. A single 8-character code is issued.",
    icon: KeyRound,
  },
  {
    n: "02",
    title: "Both sides identify",
    body: "The second person joins with the code and picks a role. Names and devices are shown to each other before anything else happens.",
    icon: Fingerprint,
  },
  {
    n: "03",
    title: "Owner consents",
    body: "On the device, the owner approves screen viewing, input assistance and file transfer separately. Android shows its own dialogs on top for native features.",
    icon: ShieldCheck,
  },
  {
    n: "04",
    title: "Session runs & audits",
    body: "Streaming, input and files flow only while consent holds. Pause, revoke or Disconnect ends it immediately; every step lands in the hash chain.",
    icon: Timer,
  },
];

function HowItWorks() {
  return (
    <section id="how" className="border-y border-white/[0.06] bg-ink-900/40 py-20">
      <div className="mx-auto max-w-7xl px-4 sm:px-6">
        <div className="grid gap-12 lg:grid-cols-[0.9fr_1.1fr]">
          <div>
            <p className="text-[11px] font-semibold uppercase tracking-[0.18em] text-brand-400">
              Session lifecycle
            </p>
            <h2 className="mt-3 text-3xl font-semibold tracking-tight text-white sm:text-4xl">
              A code opens a room. It never opens a device.
            </h2>
            <p className="mt-3 text-[14px] leading-relaxed text-slate-400">
              Sharing a session code only makes a room for two named participants. Every
              capability inside that room is asked for and approved on the device whose data is at
              stake.
            </p>
            <LinkButton href="/login" variant="secondary" size="md" className="mt-6">
              Try the flow <ArrowRight className="size-4" />
            </LinkButton>
          </div>
          <ol className="relative space-y-6 border-l border-white/[0.08] pl-6">
            {steps.map(({ n, title, body, icon: Icon }) => (
              <li key={n} className="relative">
                <span className="absolute -left-[33px] flex size-[22px] items-center justify-center rounded-full border border-brand-400/30 bg-ink-950 text-brand-300">
                  <Icon className="size-3" />
                </span>
                <div className="flex items-baseline gap-3">
                  <span className="font-mono text-[11px] text-slate-600">{n}</span>
                  <h3 className="text-[14px] font-semibold text-white">{title}</h3>
                </div>
                <p className="mt-1 text-[13px] leading-relaxed text-slate-400">{body}</p>
              </li>
            ))}
          </ol>
        </div>
      </div>
    </section>
  );
}

function Honesty() {
  const allowed = [
    { text: "Stream the owner's screen after MediaProjection consent", ok: true },
    { text: "Send taps and swipes via an enabled AccessibilityService", ok: true },
    { text: "Exchange files after recipient approval", ok: true },
    { text: "Retain an auditable record of the whole session", ok: true },
    { text: "Suppress Android's screen-capture dialog", ok: false },
    { text: "Unlock the device or interact with a locked screen", ok: false },
    { text: "Bypass OEM security or device-admin restrictions", ok: false },
    { text: "Control a device from the web console with no companion app", ok: false },
  ];
  return (
    <section className="mx-auto max-w-7xl px-4 py-20 sm:px-6">
      <div className="grid gap-10 lg:grid-cols-[1fr_1fr] lg:items-center">
        <div>
          <p className="text-[11px] font-semibold uppercase tracking-[0.18em] text-amber-400">
            Honest engineering
          </p>
          <h2 className="mt-3 text-3xl font-semibold tracking-tight text-white sm:text-4xl">
            We would rather show a limit than fake a feature.
          </h2>
          <p className="mt-3 text-[14px] leading-relaxed text-slate-400">
            Android is deliberately resistant to silent remote control. AssistLink works with those
            protections instead of around them: explicit system dialogs, on-device enablement, and
            visible indicators for as long as anything is shared.
          </p>
          <LinkButton href="/how-it-works" variant="secondary" size="md" className="mt-6">
            Read the compatibility matrix <ArrowRight className="size-4" />
          </LinkButton>
        </div>
        <div className="rounded-2xl border border-white/[0.07] bg-ink-900/60 p-2">
          <ul className="divide-y divide-white/[0.05]">
            {allowed.map((row) => (
              <li key={row.text} className="flex items-center gap-3 px-4 py-2.5">
                <span
                  className={`flex size-5 shrink-0 items-center justify-center rounded-full ${
                    row.ok
                      ? "bg-emerald-400/10 text-emerald-400"
                      : "bg-rose-400/10 text-rose-400"
                  }`}
                >
                  {row.ok ? <Check className="size-3" /> : <X className="size-3" />}
                </span>
                <span className={`text-[12.5px] ${row.ok ? "text-slate-300" : "text-slate-500"}`}>
                  {row.text}
                </span>
                {!row.ok ? (
                  <span className="ml-auto shrink-0 text-[10px] uppercase tracking-wider text-slate-600">
                    impossible
                  </span>
                ) : null}
              </li>
            ))}
          </ul>
        </div>
      </div>
    </section>
  );
}

function Milestones() {
  return (
    <section className="border-y border-white/[0.06] bg-ink-900/40 py-20">
      <div className="mx-auto max-w-7xl px-4 sm:px-6">
        <div className="mx-auto max-w-2xl text-center">
          <p className="text-[11px] font-semibold uppercase tracking-[0.18em] text-brand-400">
            Development milestones
          </p>
          <h2 className="mt-3 text-3xl font-semibold tracking-tight text-white sm:text-4xl">
            Shipped, partial, planned — labelled as such.
          </h2>
        </div>
        <div className="mt-10 grid gap-3 lg:grid-cols-5">
          {MILESTONES.map((m) => {
            const done = m.items.filter((i) => i.state === "done").length;
            const pct = Math.round((done / m.items.length) * 100);
            return (
              <div
                key={m.key}
                className="flex flex-col rounded-2xl border border-white/[0.07] bg-ink-950/60 p-4"
              >
                <div className="flex items-center justify-between">
                  <span className="font-mono text-[10px] uppercase text-slate-600">{m.key}</span>
                  <Badge
                    tone={
                      m.status === "delivered" ? "success" : m.status === "in_progress" ? "brand" : "muted"
                    }
                  >
                    {m.status.replace("_", " ")}
                  </Badge>
                </div>
                <h3 className="mt-2 text-[12.5px] font-semibold leading-snug text-slate-200">
                  {m.title.replace(/^Milestone \d+ — /, "")}
                </h3>
                <div className="mt-auto pt-3">
                  <div className="h-1 overflow-hidden rounded-full bg-white/[0.06]">
                    <div
                      className="h-full rounded-full bg-brand-400"
                      style={{ width: `${pct}%` }}
                    />
                  </div>
                  <p className="mt-1.5 text-[10px] tabular-nums text-slate-600">
                    {done}/{m.items.length} delivered
                  </p>
                </div>
              </div>
            );
          })}
        </div>
      </div>
    </section>
  );
}

function CTA() {
  return (
    <section className="mx-auto max-w-7xl px-4 py-20 sm:px-6">
      <div className="relative overflow-hidden rounded-3xl border border-brand-400/20 bg-gradient-to-br from-brand-500/[0.12] via-ink-900 to-ink-950 p-8 sm:p-12">
        <div className="pointer-events-none absolute -right-20 -top-20 size-64 rounded-full bg-brand-400/20 blur-[90px]" />
        <div className="relative grid gap-8 lg:grid-cols-[1.4fr_1fr] lg:items-center">
          <div>
            <h2 className="text-balance-tight text-2xl font-semibold tracking-tight text-white sm:text-3xl">
              Open a session and see exactly what consent looks like.
            </h2>
            <p className="mt-2 max-w-xl text-[13.5px] leading-relaxed text-slate-400">
              The demo backend lets you run two roles end to end in separate browsers. Screen
              sharing there is real WebRTC; Android-specific controls are labelled where the
              companion app is required.
            </p>
          </div>
          <div className="flex flex-wrap gap-3 lg:justify-end">
            <LinkButton href="/login" size="lg">
              Open the console <ArrowRight className="size-4" />
            </LinkButton>
            <LinkButton href="/security" variant="secondary" size="lg">
              Security overview
            </LinkButton>
          </div>
        </div>
      </div>
    </section>
  );
}

function SiteFooter() {
  return (
    <footer className="border-t border-white/[0.06] px-4 py-10 sm:px-6">
      <div className="mx-auto flex max-w-7xl flex-col gap-6 sm:flex-row sm:items-start sm:justify-between">
        <div>
          <Logo />
          <p className="mt-3 max-w-sm text-[11.5px] leading-relaxed text-slate-600">
            AssistLink is a consent-based remote-support platform for Android. It does not bypass
            Android permissions, security dialogs or device administrator policies.
          </p>
        </div>
        <div className="flex gap-10 text-[12px]">
          <div className="space-y-2">
            <p className="text-[10px] font-semibold uppercase tracking-wider text-slate-600">Product</p>
            <Link href="/login" className="block text-slate-400 hover:text-white">Console</Link>
            <Link href="/how-it-works" className="block text-slate-400 hover:text-white">How it works</Link>
            <Link href="/android" className="block text-slate-400 hover:text-white">Companion app</Link>
            <Link href="/security" className="block text-slate-400 hover:text-white">Security</Link>
            <Link href="/legal" className="block text-slate-400 hover:text-white">Legal &amp; trust</Link>
          </div>
          <div className="space-y-2">
            <p className="text-[10px] font-semibold uppercase tracking-wider text-slate-600">Account</p>
            <Link href="/login" className="block text-slate-400 hover:text-white">Sign in</Link>
            <Link href="/dashboard" className="block text-slate-400 hover:text-white">Dashboard</Link>
            <Link href="/audit" className="block text-slate-400 hover:text-white">Audit log</Link>
          </div>
        </div>
      </div>
      <div className="mx-auto mt-8 flex max-w-7xl items-center gap-2 border-t border-white/[0.05] pt-6 text-[10.5px] text-slate-700">
        <Lock className="size-3" /> © 2026 AssistLink. Session data is
        encrypted in transit and access-controlled at the row level.
        <span className="ml-auto inline-flex items-center gap-1">
          <Smartphone className="size-3" /> Companion app v1.0
        </span>
      </div>
    </footer>
  );
}
