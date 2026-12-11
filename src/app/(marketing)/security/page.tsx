import {
  Database,
  Fingerprint,
  KeyRound,
  Lock,
  ServerCog,
  ShieldCheck,
  Timer,
  Upload,
} from "lucide-react";
import { MarketingShell } from "@/components/marketing/site-shell";
import { Badge } from "@/components/ui/badge";

export const metadata = { title: "Security" };

const controls = [
  {
    icon: Fingerprint,
    title: "Authentication",
    points: [
      "Supabase Auth with magic link and password sign-in",
      "Server sessions are HMAC-signed HttpOnly cookies",
      "Every route handler and server action re-verifies the caller",
    ],
  },
  {
    icon: KeyRound,
    title: "Session codes",
    points: [
      "8 characters from an unambiguous 32-symbol alphabet",
      "Single room, at most two participants",
      "Fixed expiry between 10 and 120 minutes",
      "Join attempts rate limited per user",
    ],
  },
  {
    icon: ShieldCheck,
    title: "Consent",
    points: [
      "One grant row per capability, per session",
      "Only the device owner's role may grant or revoke",
      "Revocation demotes a live session to paused immediately",
      "Denial closes the session",
    ],
  },
  {
    icon: Lock,
    title: "Transport",
    points: [
      "WebRTC media is DTLS-SRTP encrypted peer to peer",
      "TURN credentials are minted server-side and expire in 5 minutes",
      "HTTP endpoints are same-origin and cookie authenticated",
    ],
  },
  {
    icon: Upload,
    title: "File transfer",
    points: [
      "MIME and extension allow-list, 25 MB cap, blocked executables",
      "Private storage bucket; downloads via 60-second signed URLs",
      "Recipient approval required before any bytes are released",
      "SHA-256 recorded on upload and logged on download",
    ],
  },
  {
    icon: ServerCog,
    title: "Data isolation",
    points: [
      "Row Level Security enabled on every table",
      "Mutations only through security-definer RPCs with explicit checks",
      "No service-role key reaches the browser",
    ],
  },
  {
    icon: Database,
    title: "Audit trail",
    points: [
      "Append-only security_events table with trigger-enforced immutability",
      "SHA-256 hash chain across every event in a session",
      "Built-in verifier reports the first broken link",
    ],
  },
  {
    icon: Timer,
    title: "Expiry & teardown",
    points: [
      "Client countdown, server-side expiry on read",
      "Scheduled expiry function for abandoned sessions",
      "Disconnect button ends both sides and logs the reason",
    ],
  },
];

export default function SecurityPage() {
  return (
    <MarketingShell
      eyebrow="Security overview"
      title="Security you can verify, not just read about"
      description="AssistLink's threat model assumes a curious insider, a leaked code, and a compromised browser session. Each control below is implemented in the codebase — and the audit page lets you verify the hash chain yourself."
    >
      <div className="space-y-10">
        <div className="grid gap-4 md:grid-cols-2">
          {controls.map(({ icon: Icon, title, points }) => (
            <div key={title} className="rounded-2xl border border-white/[0.07] bg-ink-900/60 p-5">
              <div className="mb-3 inline-flex rounded-xl border border-brand-400/20 bg-brand-400/10 p-2 text-brand-300">
                <Icon className="size-4" />
              </div>
              <h3 className="text-[13.5px] font-semibold text-white">{title}</h3>
              <ul className="mt-2 space-y-1.5">
                {points.map((p) => (
                  <li key={p} className="flex items-start gap-2 text-[12px] leading-relaxed text-slate-400">
                    <span className="mt-1.5 size-1 shrink-0 rounded-full bg-brand-400/60" />
                    {p}
                  </li>
                ))}
              </ul>
            </div>
          ))}
        </div>

        <section className="rounded-2xl border border-white/[0.07] bg-ink-900/40 p-6">
          <div className="flex flex-wrap items-center gap-2">
            <h2 className="text-[15px] font-semibold text-white">Explicit non-goals</h2>
            <Badge tone="warning">By design</Badge>
          </div>
          <p className="mt-2 max-w-3xl text-[12.5px] leading-relaxed text-slate-400">
            AssistLink is not a monitoring tool, a covert access tool, or a remote administration
            platform. It will not: run without on-device consent, hide itself from the device owner,
            capture screens protected by FLAG_SECURE, or operate a locked device. If a support
            workflow requires those capabilities, AssistLink is the wrong product.
          </p>
        </section>

        <section>
          <h2 className="text-[15px] font-semibold text-white">Responsible disclosure</h2>
          <p className="mt-2 max-w-3xl text-[12.5px] leading-relaxed text-slate-400">
            Report suspected vulnerabilities to the maintainers with reproduction steps. Please do
            not test against sessions you do not own. A third-party penetration test is tracked in
            Milestone 5 and has not yet been completed — treat this deployment accordingly.
          </p>
        </section>
      </div>
    </MarketingShell>
  );
}
