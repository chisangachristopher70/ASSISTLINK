"use client";

import { useActionState, useState } from "react";
import { Check, Copy, KeyRound, ShieldCheck, Terminal } from "lucide-react";
import { Button } from "@/components/ui/button";
import { FieldError, Input, Label } from "@/components/ui/field";
import { pairDeviceAction, type PairingState } from "@/app/actions/pairing";

const initial: PairingState = {};

/**
 * Issues the one-time pairing token the companion app stores in
 * EncryptedSharedPreferences. The token is shown once.
 */
export function PairingPanel() {
  const [state, action, pending] = useActionState(pairDeviceAction, initial);
  const [copied, setCopied] = useState(false);

  async function copyToken() {
    if (!state.token) return;
    try {
      await navigator.clipboard.writeText(state.token);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      setCopied(false);
    }
  }

  if (state.ok && state.token) {
    return (
      <div className="space-y-4 p-5">
        <div className="rounded-xl border border-emerald-400/25 bg-emerald-400/[0.05] p-4">
          <p className="flex items-center gap-1.5 text-[12px] font-semibold text-emerald-200">
            <ShieldCheck className="size-3.5" /> Device record created · pairing token issued
          </p>
          <p className="mt-1 text-[11.5px] leading-relaxed text-emerald-100/70">
            Copy this token now — it is shown once. Paste it into the companion app when prompted.
            It expires {state.expiresAt ? new Date(state.expiresAt).toLocaleString() : "in 7 days"}.
          </p>
        </div>
        <div className="rounded-xl border border-white/[0.08] bg-ink-950/80 p-3">
          <p className="mb-1.5 text-[10px] font-semibold uppercase tracking-wider text-slate-500">
            Pairing token
          </p>
          <code className="block max-h-24 overflow-y-auto break-all font-mono text-[10.5px] leading-relaxed text-brand-200">
            {state.token}
          </code>
        </div>
        <div className="flex gap-2">
          <Button
            size="sm"
            onClick={copyToken}
            icon={copied ? <Check className="size-3.5" /> : <Copy className="size-3.5" />}
          >
            {copied ? "Copied" : "Copy token"}
          </Button>
          <Button size="sm" variant="ghost" onClick={() => window.location.reload()}>
            Done
          </Button>
        </div>
        <p className="text-[10.5px] leading-relaxed text-slate-600">
          Treat this like a password: it authenticates as you. Revoke it by signing out of all
          sessions if a device is lost.
        </p>
      </div>
    );
  }

  return (
    <form action={action} className="space-y-3.5 p-5">
      <div>
        <Label htmlFor="pair-name" hint="Shown on the device">
          Device name
        </Label>
        <Input id="pair-name" name="name" required placeholder="Amara's Pixel" className="h-9" />
      </div>
      <div>
        <Label htmlFor="pair-model">Model</Label>
        <Input id="pair-model" name="model" required placeholder="Pixel 7a" className="h-9" />
      </div>
      <div>
        <Label htmlFor="pair-version">Android version</Label>
        <Input id="pair-version" name="androidVersion" required placeholder="14" className="h-9" />
      </div>
      <FieldError>{state.error}</FieldError>
      <Button
        type="submit"
        size="sm"
        loading={pending}
        className="w-full"
        icon={<KeyRound className="size-3.5" />}
      >
        Create record &amp; issue token
      </Button>
      <div className="rounded-lg border border-white/[0.06] bg-white/[0.02] p-2.5">
        <p className="flex items-center gap-1.5 text-[10.5px] font-medium text-slate-400">
          <Terminal className="size-3" /> Companion install
        </p>
        <code className="mt-1 block font-mono text-[10px] leading-relaxed text-slate-500">
          ./gradlew :app:assembleDebug
          <br />
          adb install app-debug.apk
        </code>
      </div>
    </form>
  );
}
