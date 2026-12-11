"use client";

import { useTransition } from "react";
import {
  AlertTriangle,
  CheckCircle2,
  MonitorPlay,
  MousePointerClick,
  ShieldQuestion,
  Upload,
  XCircle,
  ShieldOff,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { cn } from "@/lib/utils";
import { consentAction } from "@/app/actions/sessions";
import type { CapabilityKey, ConsentGrant, RemoteSession } from "@/lib/domain";
import { CAPABILITY_LABELS } from "@/lib/domain";

const icons: Record<CapabilityKey, typeof MonitorPlay> = {
  screen_view: MonitorPlay,
  remote_input: MousePointerClick,
  file_transfer: Upload,
};

const explanations: Record<CapabilityKey, { what: string; why: string; limits: string }> = {
  screen_view: {
    what: "Streams your screen to the support agent through an encrypted WebRTC connection.",
    why: "The agent needs to see the problem to diagnose it.",
    limits:
      "Android shows its own capture dialog every time. Apps that block screenshots (banking, passwords) stay blank.",
  },
  remote_input: {
    what: "Lets the agent send taps, swipes and scrolls to your device.",
    why: "Faster than describing where to tap, especially for settings changes.",
    limits:
      "Requires the companion app's AccessibilityService, which only you can enable in Android Settings. Secure surfaces and locked devices are off-limits.",
  },
  file_transfer: {
    what: "Both sides can offer files. Nothing downloads until the other side approves it.",
    why: "Screenshots, logs and configuration files explain issues faster.",
    limits: "25 MB per file. Executables and scripts are blocked. Files stay private until approved.",
  },
};

export function ConsentPanel({
  session,
  isOwner,
  onRefresh,
}: {
  session: RemoteSession;
  isOwner: boolean;
  onRefresh: () => void;
}) {
  const [pending, startTransition] = useTransition();

  function decide(capability: CapabilityKey, decision: "granted" | "denied" | "revoked") {
    const form = new FormData();
    form.set("sessionId", session.id);
    form.set("capability", capability);
    form.set("decision", decision);
    startTransition(async () => {
      await consentAction({}, form);
      onRefresh();
    });
  }

  const closed = session.status === "ended" || session.status === "expired";

  return (
    <div className="space-y-3 p-5">
      {!isOwner ? (
        <div className="rounded-xl border border-white/[0.07] bg-white/[0.02] px-4 py-3 text-[12px] leading-relaxed text-slate-400">
          <ShieldQuestion className="mr-1.5 inline size-3.5 text-brand-300" />
          Wait for <span className="font-medium text-slate-200">the device owner</span> to approve
          each capability below. Only they can grant consent — this panel is read-only for you.
        </div>
      ) : null}

      {session.requested_capabilities.map((capability) => {
        const grant: ConsentGrant | undefined = session.consents.find(
          (c) => c.capability === capability,
        );
        const state = grant?.state ?? "not_requested";
        const Icon = icons[capability];
        const copy = explanations[capability];
        const granted = state === "granted";
        const denied = state === "denied";
        const revoked = state === "revoked";

        return (
          <div
            key={capability}
            className={cn(
              "rounded-xl border p-4 transition",
              granted
                ? "border-emerald-400/25 bg-emerald-400/[0.05]"
                : denied || revoked
                  ? "border-rose-400/20 bg-rose-400/[0.04]"
                  : "border-white/[0.08] bg-white/[0.02]",
            )}
          >
            <div className="flex items-start gap-3">
              <span
                className={cn(
                  "mt-0.5 rounded-lg border p-1.5",
                  granted
                    ? "border-emerald-400/30 bg-emerald-400/10 text-emerald-300"
                    : "border-white/10 bg-white/[0.03] text-slate-400",
                )}
              >
                <Icon className="size-4" />
              </span>
              <div className="min-w-0 flex-1">
                <div className="flex flex-wrap items-center gap-2">
                  <h4 className="text-[13px] font-semibold text-white">
                    {CAPABILITY_LABELS[capability]}
                  </h4>
                  {granted ? (
                    <Badge tone="success">
                      <CheckCircle2 className="size-3" /> Granted
                    </Badge>
                  ) : denied ? (
                    <Badge tone="danger">
                      <XCircle className="size-3" /> Denied
                    </Badge>
                  ) : revoked ? (
                    <Badge tone="danger">
                      <ShieldOff className="size-3" /> Revoked
                    </Badge>
                  ) : (
                    <Badge tone="warning" dot>
                      Awaiting owner
                    </Badge>
                  )}
                </div>
                <p className="mt-1 text-[12px] leading-relaxed text-slate-400">{copy.what}</p>
                <p className="mt-1 text-[11px] leading-relaxed text-slate-500">
                  <span className="text-slate-400">Why: </span>
                  {copy.why}
                </p>
                <p className="mt-1 flex items-start gap-1.5 text-[11px] leading-relaxed text-amber-200/70">
                  <AlertTriangle className="mt-0.5 size-3 shrink-0" />
                  {copy.limits}
                </p>

                {isOwner && !closed ? (
                  <div className="mt-3 flex flex-wrap gap-2">
                    {!granted ? (
                      <Button
                        size="sm"
                        variant="success"
                        loading={pending}
                        onClick={() => decide(capability, "granted")}
                      >
                        Allow {CAPABILITY_LABELS[capability].toLowerCase()}
                      </Button>
                    ) : (
                      <Button
                        size="sm"
                        variant="danger"
                        loading={pending}
                        onClick={() => decide(capability, "revoked")}
                      >
                        Revoke consent
                      </Button>
                    )}
                    {!granted && !denied ? (
                      <Button
                        size="sm"
                        variant="ghost"
                        disabled={pending}
                        onClick={() => decide(capability, "denied")}
                      >
                        Deny &amp; close session
                      </Button>
                    ) : null}
                  </div>
                ) : null}
                {granted && grant?.granted_at ? (
                  <p className="mt-2 text-[10px] text-slate-500">
                    Approved {new Date(grant.granted_at).toLocaleTimeString()} via{" "}
                    {grant.method === "web_dialog"
                      ? "web consent dialog"
                      : grant.method?.replaceAll("_", " ") ?? "—"}
                  </p>
                ) : null}
              </div>
            </div>
          </div>
        );
      })}
    </div>
  );
}
