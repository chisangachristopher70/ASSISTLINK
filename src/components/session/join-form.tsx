"use client";

import { useActionState, useState } from "react";
import { ArrowRight } from "lucide-react";
import { Button } from "@/components/ui/button";
import { FieldError, Input, Label } from "@/components/ui/field";
import { joinSessionAction, type FormState } from "@/app/actions/sessions";
import { cn, formatSessionCode } from "@/lib/utils";
import type { ParticipantRole } from "@/lib/domain";

const initial: FormState = {};

export function JoinForm() {
  const [state, action, pending] = useActionState(joinSessionAction, initial);
  const [code, setCode] = useState("");
  const [role, setRole] = useState<ParticipantRole>("support_agent");
  const digits = code.replace(/[^A-Z0-9]/g, "").length;

  return (
    <form action={action} className="space-y-5 p-5">
      <div>
        <Label htmlFor="code" hint={`${digits}/8 characters`}>
          Session code
        </Label>
        <Input
          id="code"
          name="code"
          value={code}
          onChange={(event) => setCode(formatSessionCode(event.target.value))}
          placeholder="ABCD-2345"
          autoComplete="off"
          autoCapitalize="characters"
          spellCheck={false}
          inputMode="text"
          className="h-14 text-center font-mono text-2xl tracking-[0.3em]"
          required
        />
        <div className="mt-2 flex gap-1">
          {Array.from({ length: 8 }).map((_, i) => (
            <span
              key={i}
              className={cn(
                "h-1 flex-1 rounded-full transition",
                i < digits ? "bg-brand-400" : "bg-white/[0.06]",
              )}
            />
          ))}
        </div>
      </div>

      <div>
        <Label>I am joining as</Label>
        <div className="grid gap-2 sm:grid-cols-2">
          {(
            [
              {
                key: "support_agent" as const,
                title: "Support agent",
                desc: "I'm helping someone with their device.",
              },
              {
                key: "device_owner" as const,
                title: "Device owner",
                desc: "This is my device; I'll approve what's shared.",
              },
            ]
          ).map((option) => (
            <button
              key={option.key}
              type="button"
              onClick={() => setRole(option.key)}
              className={cn(
                "rounded-xl border p-3.5 text-left transition",
                role === option.key
                  ? "border-brand-400/40 bg-brand-400/[0.06]"
                  : "border-white/[0.07] bg-white/[0.02] hover:border-white/[0.14]",
              )}
            >
              <span className="block text-[13px] font-medium text-slate-200">{option.title}</span>
              <span className="mt-0.5 block text-[11px] leading-relaxed text-slate-500">{option.desc}</span>
            </button>
          ))}
        </div>
        <input type="hidden" name="role" value={role} />
      </div>

      <FieldError>{state.error}</FieldError>

      <Button
        type="submit"
        size="lg"
        className="w-full"
        loading={pending}
        disabled={digits !== 8}
        icon={<ArrowRight className="size-4" />}
      >
        Join session room
      </Button>
      <p className="text-center text-[11px] leading-relaxed text-slate-500">
        You&apos;ll see the room before any capability is active.
      </p>
    </form>
  );
}
