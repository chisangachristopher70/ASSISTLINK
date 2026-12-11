import { MarketingShell } from "@/components/marketing/site-shell";
import { Badge } from "@/components/ui/badge";

export const metadata = { title: "Legal & trust" };

const sections = [
  {
    title: "Data we process",
    body: [
      "Account identity from Supabase Auth: email address and display name. Nothing else is required to use AssistLink.",
      "Device records you create: nickname, model, Android version and app version. You choose every value.",
      "Session metadata: session code, participants, timestamps, expiry, requested capabilities and the consent decision for each.",
      "Security events: summaries of sign-in, join, consent, file and disconnect actions, with a hash chain for integrity. No screen frames, keystrokes or typed content are logged.",
      "Files you choose to send: the file itself, its name, MIME type, size and SHA-256 digest, retained until the session owner deletes it.",
    ],
  },
  {
    title: "What we never collect",
    body: [
      "Screen frames are peer-to-peer over WebRTC and are not recorded by AssistLink servers.",
      "No keystrokes, clipboard contents, notification text, contact lists, location or microphone audio.",
      "No accessibility node text: the companion's AccessibilityService reads only window bounds to map coordinates.",
      "No third-party analytics or advertising pixels in the console. No marketing email by default.",
    ],
  },
  {
    title: "Consent model",
    body: [
      "Session creation never grants access. A code only opens a two-person room.",
      "Each capability is granted separately, by the role declared as device owner for that session, and can be revoked mid-session without ending it.",
      "Android captures screen content only after the platform's own MediaProjection dialog is accepted for that specific share.",
      "The companion app records consent locally in encrypted storage; a server compromise alone cannot re-enable a capability on a device.",
    ],
  },
  {
    title: "Retention",
    body: [
      "Sessions expire automatically between 10 and 120 minutes; expiry is enforced on the server, not just the client.",
      "Security events are append-only and retained for the life of the session record so disputes can be reconstructed.",
      "Files remain in private storage until the session record is deleted by its owner or an administrator follows the deletion runbook.",
      "Deleting an account cascades to devices, sessions, participants, consents, events and file records.",
    ],
  },
  {
    title: "Access control",
    body: [
      "Row Level Security is enabled on every table; session rows are readable only by participants.",
      "All privileged mutations run through security-definer functions that re-check the caller's role.",
      "Storage buckets are private; downloads use short-lived signed URLs issued only after recipient approval.",
      "The service-role key exists only in server environment variables and never reaches a browser or a device.",
    ],
  },
  {
    title: "Your responsibilities as an operator",
    body: [
      "Obtain informed consent from the person receiving support before a session starts, and confirm you are speaking to the account owner.",
      "Do not ask a device owner to disable security features, sideload untrusted apps or share passwords.",
      "Respect the limits this product documents. If a task needs capabilities Android forbids, use an in-person process.",
      "Configure TURN credentials, rotate secrets and run the deletion runbook on the schedule your policy requires.",
    ],
  },
  {
    title: "Known limitations & disclosures",
    body: [
      "The demo backend is for evaluation only: in-memory state, no multi-instance persistence and no production guarantees.",
      "A third-party penetration test has not been completed. Treat new deployments accordingly.",
      "Android behaviour varies by manufacturer. The compatibility matrix documents tested API levels, not every OEM build.",
      "AssistLink cannot capture FLAG_SECURE surfaces, cannot operate a locked device and cannot accept permission dialogs on someone's behalf. This is intentional.",
    ],
  },
];

export default function LegalPage() {
  return (
    <MarketingShell
      eyebrow="Legal & trust center"
      title="What AssistLink does with data, in plain language"
      description="This page describes the shipped behaviour of the code in this repository. It is a transparency document for evaluators, not a substitute for a signed DPA or your organisation's legal review."
    >
      <div className="space-y-8">
        <div className="flex flex-wrap gap-2">
          <Badge tone="brand">No screen recording</Badge>
          <Badge tone="success">RLS on every table</Badge>
          <Badge tone="warning">Demo backend = evaluation only</Badge>
          <Badge tone="neutral">No analytics</Badge>
        </div>

        <div className="rounded-2xl border border-white/[0.07] bg-ink-900/50 p-5">
          <p className="text-[12.5px] leading-relaxed text-slate-400">
            <span className="font-semibold text-slate-200">Effective date:</span> 11 December 2026 ·
            <span className="ml-1 font-semibold text-slate-200">Version:</span> 1.0 (initial release)
          </p>
        </div>

        <div className="space-y-6">
          {sections.map((section, index) => (
            <section key={section.title} className="rounded-2xl border border-white/[0.07] bg-ink-900/40 p-6">
              <h2 className="flex items-baseline gap-2 text-[15px] font-semibold text-white">
                <span className="font-mono text-[11px] text-slate-600">
                  {String(index + 1).padStart(2, "0")}
                </span>
                {section.title}
              </h2>
              <ul className="mt-3 space-y-2">
                {section.body.map((item) => (
                  <li key={item} className="flex items-start gap-2 text-[12.5px] leading-relaxed text-slate-400">
                    <span className="mt-1.5 size-1 shrink-0 rounded-full bg-brand-400/60" />
                    {item}
                  </li>
                ))}
              </ul>
            </section>
          ))}
        </div>
      </div>
    </MarketingShell>
  );
}
