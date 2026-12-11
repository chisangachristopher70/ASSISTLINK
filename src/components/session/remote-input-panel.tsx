"use client";

import { useState } from "react";
import { Accessibility, Info, MousePointerClick, Pause } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardHeader } from "@/components/ui/card";
import type { RemoteSession } from "@/lib/domain";

/**
 * Remote input assistance panel.
 *
 * This panel is honest by construction: it never claims to control a device
 * from the browser. It shows the exact Android mechanism, the consent state,
 * and what is impossible.
 */
export function RemoteInputPanel({
  session,
  isOwner,
}: {
  session: RemoteSession;
  isOwner: boolean;
}) {
  const [expanded, setExpanded] = useState(false);
  const grant = session.consents.find((c) => c.capability === "remote_input");
  const state = grant?.state ?? "not_requested";
  const active = session.status === "active" && state === "granted";

  return (
    <Card>
      <CardHeader
        eyebrow="Milestone 4"
        title="Input assistance"
        description="Delivered by the companion app's AccessibilityService"
        action={
          active ? (
            <Badge tone="success" dot>
              Enabled
            </Badge>
          ) : state === "granted" ? (
            <Badge tone="warning">Granted · session {session.status}</Badge>
          ) : (
            <Badge tone="neutral">Off</Badge>
          )
        }
      />
      <div className="space-y-3 p-5">
        <div className="flex items-start gap-3 rounded-xl border border-white/[0.07] bg-white/[0.02] p-3.5">
          <Accessibility className="mt-0.5 size-4 shrink-0 text-brand-300" />
          <div className="text-[12px] leading-relaxed text-slate-400">
            <p className="font-medium text-slate-200">How Android allows this</p>
            <p className="mt-1">
              The owner enables AssistLink&apos;s AccessibilityService in Android Settings, then
              approves input assistance for this session. The agent&apos;s taps arrive as{" "}
              <span className="font-mono text-[11px] text-slate-300">GestureDescription</span>{" "}
              events dispatched by that service on the device itself.
            </p>
          </div>
        </div>

        <div className="rounded-xl border border-amber-400/20 bg-amber-400/[0.05] p-3.5">
          <p className="flex items-center gap-1.5 text-[12px] font-medium text-amber-200">
            <Info className="size-3.5" /> What it cannot do
          </p>
          <ul className="mt-1.5 space-y-1 text-[11px] leading-relaxed text-amber-100/75">
            <li>• Accept Android permission dialogs or the MediaProjection prompt for the owner.</li>
            <li>• Interact inside FLAG_SECURE surfaces or while the device is locked.</li>
            <li>• Press hardware keys or bypass OEM security / device admin restrictions.</li>
            <li>• Control anything from this browser tab — the permission lives on the device.</li>
          </ul>
        </div>

        {expanded ? (
          <div className="rounded-xl border border-white/[0.07] p-3.5 text-[11px] leading-relaxed text-slate-400">
            <p className="mb-1.5 font-medium text-slate-300">Companion app contract</p>
            <pre className="overflow-x-auto rounded-lg bg-ink-950/80 p-3 font-mono text-[10px] leading-relaxed text-slate-400">
{`POST /v1/sessions/{id}/control      # agent → server
{ "action": "tap", "x": 0.42, "y": 0.71 }   # normalised 0..1

device dispatch (Kotlin)
  GestureDescription.Builder()
    .addStroke(StrokeDescription(path, 0, 80))
  accessibilityService.dispatchGesture(...)

server enforces: role=agent, status=active,
consent(remote_input)=granted, session not paused`}
            </pre>
          </div>
        ) : null}

        <div className="flex flex-wrap items-center gap-2">
          {active && !isOwner ? (
            <Button size="sm" disabled icon={<MousePointerClick className="size-3.5" />}>
              Tap the live view to guide
            </Button>
          ) : null}
          {active && isOwner ? (
            <Badge tone="brand" dot>
              Input assistance active — pause anytime
            </Badge>
          ) : null}
          {!active ? (
            <span className="inline-flex items-center gap-1.5 text-[11px] text-slate-500">
              <Pause className="size-3" />
              {state !== "granted"
                ? "Consent for input assistance has not been granted."
                : "Session must be active for input delivery."}
            </span>
          ) : null}
          <button
            type="button"
            onClick={() => setExpanded((v) => !v)}
            className="ml-auto text-[11px] text-brand-300 hover:text-brand-200"
          >
            {expanded ? "Hide protocol" : "View protocol"}
          </button>
        </div>
      </div>
    </Card>
  );
}
