"use client";

import { useEffect, useState } from "react";
import { AlertTriangle, MonitorPlay, ShieldCheck } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/field";
import type { CapabilityKey } from "@/lib/domain";
import { CAPABILITY_LABELS } from "@/lib/domain";

/**
 * Pre-share confirmation. Nothing is captured until the owner ticks the boxes
 * AND the browser's own getDisplayMedia dialog is accepted.
 */
export function ShareConsentModal({
  open,
  capabilities,
  onCancel,
  onConfirm,
}: {
  open: boolean;
  capabilities: CapabilityKey[];
  onCancel: () => void;
  onConfirm: () => void;
}) {
  useEscape(open, onCancel);
  if (!open) return null;

  // Remounting the dialog on each open resets the acknowledgements without an
  // effect, so the boxes can never carry over from a previous share.
  return <ShareConsentDialog capabilities={capabilities} onCancel={onCancel} onConfirm={onConfirm} />;
}

function useEscape(open: boolean, onCancel: () => void) {
  useEffect(() => {
    function onKey(event: KeyboardEvent) {
      if (event.key === "Escape") onCancel();
    }
    if (!open) return;
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [open, onCancel]);
}

function ShareConsentDialog({
  capabilities,
  onCancel,
  onConfirm,
}: {
  capabilities: CapabilityKey[];
  onCancel: () => void;
  onConfirm: () => void;
}) {
  const [ack, setAck] = useState(false);
  const [limited, setLimited] = useState(false);

  return (
    <div className="fixed inset-0 z-50 flex items-end justify-center bg-ink-950/80 p-4 backdrop-blur-sm sm:items-center">
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="share-title"
        className="w-full max-w-lg overflow-hidden rounded-2xl border border-white/10 bg-ink-900 shadow-2xl animate-fade-up"
      >
        <div className="border-b border-white/[0.06] px-5 py-4">
          <div className="flex items-center gap-2 text-brand-300">
            <MonitorPlay className="size-4" />
            <span className="text-[11px] font-semibold uppercase tracking-[0.14em]">
              Screen share consent
            </span>
          </div>
          <h2 id="share-title" className="mt-1.5 text-lg font-semibold text-white">
            Share your screen with the support agent?
          </h2>
        </div>
        <div className="space-y-4 p-5">
          <div className="rounded-xl border border-white/[0.07] bg-white/[0.02] p-3.5 text-[12px] leading-relaxed text-slate-400">
            <p className="mb-2 flex items-center gap-1.5 font-medium text-slate-200">
              <ShieldCheck className="size-3.5 text-brand-300" /> What happens next
            </p>
            <ol className="list-decimal space-y-1 pl-4">
              <li>Your browser shows its own &ldquo;Choose what to share&rdquo; picker.</li>
              <li>Only the surface you pick is streamed, peer-to-peer and encrypted.</li>
              <li>A red &ldquo;Stop sharing&rdquo; control stays visible the whole time.</li>
              <li>You can end everything instantly with Disconnect.</li>
            </ol>
          </div>

          <div className="rounded-xl border border-amber-400/20 bg-amber-400/[0.06] p-3.5 text-[12px] leading-relaxed text-amber-100/85">
            <p className="flex items-center gap-1.5 font-medium text-amber-200">
              <AlertTriangle className="size-3.5" /> What this is not
            </p>
            <p className="mt-1">
              This is a <strong>browser WebRTC demonstration</strong> of the streaming
              pipeline. Native Android capture runs through MediaProjection in the companion
              app and always shows Android&apos;s own dialog too.
            </p>
          </div>

          <div className="space-y-2">
            <Checkbox
              checked={ack}
              onChange={setAck}
              label="I am the device owner and I approve sharing my screen"
              description={`Capabilities in this session: ${capabilities.map((c) => CAPABILITY_LABELS[c]).join(", ") || "screen viewing"}`}
            />
            <Checkbox
              checked={limited}
              onChange={setLimited}
              label="I understand screen capture can be blocked by some apps"
              description="Android blocks FLAG_SECURE surfaces; AssistLink will show a blank placeholder rather than bypassing them."
            />
          </div>
        </div>
        <div className="flex items-center justify-end gap-2 border-t border-white/[0.06] bg-ink-950/40 px-5 py-4">
          <Button variant="ghost" onClick={onCancel}>
            Cancel
          </Button>
          <Button disabled={!ack || !limited} onClick={onConfirm} icon={<MonitorPlay className="size-4" />}>
            Continue to browser picker
          </Button>
        </div>
      </div>
    </div>
  );
}
