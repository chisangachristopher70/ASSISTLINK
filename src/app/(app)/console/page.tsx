import { Suspense } from "react";
import {
  Check,
  CircleStop,
  Fingerprint,
  KeyRound,
  MonitorPlay,
  ShieldCheck,
  Timer,
  Upload,
} from "lucide-react";
import { requireAuth } from "@/server/auth";
import { Topbar } from "@/components/app-shell/topbar";
import { LinkButton } from "@/components/ui/button";
import { Card, CardHeader } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { backendKind } from "@/server/store";

export const metadata = { title: "Support console" };

export default function ConsolePage() {
  return (
    <Suspense fallback={<div className="min-h-svh" />}>
      <ConsoleContent />
    </Suspense>
  );
}

async function ConsoleContent() {
  const auth = await requireAuth();
  if (!auth) return null;
  const demo = backendKind() === "memory";

  return (
    <>
      <Topbar
        title="Support console"
        subtitle="Agent workspace · what each control really does"
        user={auth.user}
      />
      <main className="mx-auto w-full max-w-7xl flex-1 space-y-6 px-4 py-6 sm:px-6">
        <Card className="border-brand-400/20 bg-gradient-to-br from-brand-400/[0.06] to-transparent">
          <div className="flex flex-col gap-4 p-6 sm:flex-row sm:items-center">
            <div className="flex-1">
              <h2 className="text-lg font-semibold text-white">Ready for a call?</h2>
              <p className="mt-1 max-w-xl text-[12.5px] leading-relaxed text-slate-400">
                Join a device owner&apos;s session with their code, or create your own room and
                share the code with them. You will never receive screen or input access until they
                approve it.
              </p>
            </div>
            <div className="flex flex-wrap gap-2">
              <LinkButton href="/sessions" size="md">
                <KeyRound className="size-4" /> Join / create
              </LinkButton>
              <LinkButton href="/audit" variant="secondary" size="md">
                Audit trail
              </LinkButton>
            </div>
          </div>
        </Card>

        <div className="grid gap-6 lg:grid-cols-[1.35fr_1fr]">
          <Card>
            <CardHeader
              eyebrow="Agent playbook"
              title="Run the call the same way every time"
              description="A consent-first script that survives compliance review"
            />
            <ol className="divide-y divide-white/[0.05]">
              {[
                {
                  icon: Fingerprint,
                  title: "Verify the person, not just the code",
                  body: "Codes are shareable. Confirm the caller's name and the device on screen before moving on.",
                },
                {
                  icon: MonitorPlay,
                  title: "Ask for screen viewing first",
                  body: "Start with the smallest capability. Only escalate to input assistance if the owner offers it.",
                },
                {
                  icon: ShieldCheck,
                  title: "Narrate every action",
                  body: "Say what you are about to tap and why. The owner's persistent indicator is your shared source of truth.",
                },
                {
                  icon: Upload,
                  title: "Agree on files before sending",
                  body: "Tell the owner what you are sending and why. Their approval is required before it becomes downloadable.",
                },
                {
                  icon: CircleStop,
                  title: "Close the session explicitly",
                  body: "Use Disconnect rather than closing the tab. You will both see the session move to Ended.",
                },
              ].map(({ icon: Icon, title, body }) => (
                <li key={title} className="flex gap-3 px-5 py-4">
                  <span className="mt-0.5 flex size-8 shrink-0 items-center justify-center rounded-lg border border-brand-400/20 bg-brand-400/10 text-brand-300">
                    <Icon className="size-4" />
                  </span>
                  <div>
                    <p className="text-[13px] font-medium text-slate-200">{title}</p>
                    <p className="mt-0.5 text-[11.5px] leading-relaxed text-slate-500">{body}</p>
                  </div>
                </li>
              ))}
            </ol>
          </Card>

          <div className="space-y-6">
            <Card>
              <CardHeader title="Browser requirements" description="For the WebRTC demo path" />
              <ul className="space-y-2 p-5 text-[12px] text-slate-400">
                {[
                  "Chrome 90+, Edge 90+ or Firefox 90+ on desktop",
                  "getDisplayMedia (none on mobile Safari)",
                  "Camera/mic not required — video only",
                  "TURN recommended for restrictive networks",
                ].map((item) => (
                  <li key={item} className="flex items-start gap-2">
                    <Check className="mt-0.5 size-3.5 shrink-0 text-emerald-400" /> {item}
                  </li>
                ))}
              </ul>
              <div className="border-t border-white/[0.06] px-5 py-3">
                <Badge tone={demo ? "warning" : "success"}>
                  <Timer className="size-3" />
                  {demo ? "demo backend · polling signalling" : "supabase · realtime signalling"}
                </Badge>
              </div>
            </Card>

            <Card className="p-5">
              <h3 className="text-[13px] font-semibold text-white">Escalation boundary</h3>
              <p className="mt-1.5 text-[11.5px] leading-relaxed text-slate-400">
                Some issues genuinely cannot be solved through AssistLink — a locked device, an
                invalidated account, or a phone that will not boot. Escalate those to an
                in-person or verified-identity process. Do not ask the owner to disable security
                features to make a session work.
              </p>
              <div className="mt-3 flex flex-wrap gap-1.5">
                <Badge tone="danger">never bypass dialogs</Badge>
                <Badge tone="danger">never request passwords</Badge>
                <Badge tone="danger">never unlock for them</Badge>
              </div>
            </Card>
          </div>
        </div>
      </main>
    </>
  );
}
