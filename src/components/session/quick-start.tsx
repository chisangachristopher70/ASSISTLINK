"use client";

import { useActionState, useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import {
  ArrowRight,
  Copy,
  Check,
  KeyRound,
  MonitorSmartphone,
  Smartphone,
  Timer,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Checkbox, Input, Label, FieldError } from "@/components/ui/field";
import { createSessionAction, joinSessionAction, type FormState } from "@/app/actions/sessions";
import { formatSessionCode } from "@/lib/utils";
import { cn } from "@/lib/utils";
import type { CapabilityKey, ParticipantRole } from "@/lib/domain";
import { CAPABILITY_LABELS } from "@/lib/domain";

const initial: FormState = {};

const capabilities: {
  key: CapabilityKey;
  title: string;
  description: string;
  requiresApp?: boolean;
}[] = [
  {
    key: "screen_view",
    title: "Screen viewing",
    description: "See the shared screen live. Needs MediaProjection approval on the device.",
    requiresApp: true,
  },
  {
    key: "remote_input",
    title: "Input assistance",
    description: "Guide taps and swipes. Needs an enabled AccessibilityService.",
    requiresApp: true,
  },
  {
    key: "file_transfer",
    title: "File transfer",
    description: "Exchange files — each one needs recipient approval before download.",
  },
];

const ttls = [10, 15, 30, 60, 120];

export function QuickStart() {
  const router = useRouter();
  const [tab, setTab] = useState<"create" | "join">("create");
  const [role, setRole] = useState<ParticipantRole>("device_owner");
  const [ttl, setTtl] = useState(30);
  const [caps, setCaps] = useState<CapabilityKey[]>(["screen_view", "file_transfer"]);
  const [createState, createAction, creating] = useActionState(createSessionAction, initial);
  const [joinState, joinAction, joining] = useActionState(joinSessionAction, initial);
  const [code, setCode] = useState("");
  const [copied, setCopied] = useState(false);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => () => {
    if (timer.current) clearTimeout(timer.current);
  }, []);

  function toggleCap(key: CapabilityKey, on: boolean) {
    setCaps((prev) => (on ? [...new Set([...prev, key])] : prev.filter((c) => c !== key)));
  }

  async function copyCode() {
    if (!createState.code) return;
    try {
      await navigator.clipboard.writeText(createState.code);
      setCopied(true);
      timer.current = setTimeout(() => setCopied(false), 1600);
    } catch {
      setCopied(false);
    }
  }

  return (
    <div>
      <div className="mb-5 flex rounded-xl border border-white/[0.08] bg-ink-950/60 p-1 text-[13px]">
        {(
          [
            { key: "create", label: "Create a session", icon: KeyRound },
            { key: "join", label: "Join with a code", icon: ArrowRight },
          ] as const
        ).map(({ key, label, icon: Icon }) => (
          <button
            key={key}
            type="button"
            onClick={() => setTab(key)}
            className={cn(
              "flex flex-1 items-center justify-center gap-2 rounded-lg px-3 py-2 font-medium transition",
              tab === key ? "bg-white/[0.08] text-white" : "text-slate-500 hover:text-slate-300",
            )}
          >
            <Icon className="size-3.5" />
            {label}
          </button>
        ))}
      </div>

      {tab === "create" ? (
        createState.ok && createState.code ? (
          <div className="rounded-2xl border border-brand-400/25 bg-brand-400/[0.06] p-5">
            <p className="text-[11px] font-semibold uppercase tracking-[0.14em] text-brand-300">
              Session ready
            </p>
            <p className="mt-1 text-[13px] text-slate-400">
              Read this code to the other person. It works once and expires automatically.
            </p>
            <div className="mt-4 flex flex-wrap items-center gap-3">
              <div className="rounded-xl border border-white/10 bg-ink-950/80 px-5 py-3 font-mono text-2xl font-semibold tracking-[0.18em] text-white">
                {createState.code}
              </div>
              <Button variant="secondary" size="sm" onClick={copyCode} icon={copied ? <Check className="size-3.5" /> : <Copy className="size-3.5" />}>
                {copied ? "Copied" : "Copy"}
              </Button>
            </div>
            <div className="mt-4 flex flex-wrap gap-2">
              <Button size="sm" onClick={() => router.push("/sessions")} icon={<ArrowRight className="size-3.5" />}>
                Open session room
              </Button>
              <Button
                size="sm"
                variant="ghost"
                onClick={() => router.refresh()}
              >
                Create another
              </Button>
            </div>
          </div>
        ) : (
          <form action={createAction} className="space-y-5">
            <div>
              <Label>I am the…</Label>
              <div className="grid gap-2 sm:grid-cols-2">
                {(
                  [
                    {
                      key: "device_owner" as const,
                      title: "Device owner",
                      desc: "My screen is shared; I approve every capability.",
                      icon: Smartphone,
                    },
                    {
                      key: "support_agent" as const,
                      title: "Support agent",
                      desc: "I receive the share and help solve the issue.",
                      icon: MonitorSmartphone,
                    },
                  ]
                ).map(({ key, title, desc, icon: Icon }) => (
                  <button
                    key={key}
                    type="button"
                    onClick={() => setRole(key)}
                    className={cn(
                      "flex items-start gap-3 rounded-xl border p-3.5 text-left transition",
                      role === key
                        ? "border-brand-400/40 bg-brand-400/[0.06]"
                        : "border-white/[0.07] bg-white/[0.02] hover:border-white/[0.14]",
                    )}
                  >
                    <Icon className={cn("mt-0.5 size-4", role === key ? "text-brand-300" : "text-slate-500")} />
                    <span>
                      <span className="block text-[13px] font-medium text-slate-200">{title}</span>
                      <span className="block text-[11px] leading-relaxed text-slate-500">{desc}</span>
                    </span>
                  </button>
                ))}
              </div>
              <input type="hidden" name="role" value={role} />
            </div>

            <div>
              <Label hint="Auto-disconnects at expiry">Session lifetime</Label>
              <div className="flex flex-wrap gap-2">
                {ttls.map((value) => (
                  <button
                    key={value}
                    type="button"
                    onClick={() => setTtl(value)}
                    className={cn(
                      "rounded-lg border px-3 py-1.5 text-[12px] font-medium tabular-nums transition",
                      ttl === value
                        ? "border-brand-400/40 bg-brand-400/10 text-brand-200"
                        : "border-white/[0.07] text-slate-400 hover:border-white/[0.15]",
                    )}
                  >
                    {value >= 60 ? `${value / 60} hr` : `${value} min`}
                  </button>
                ))}
              </div>
              <input type="hidden" name="ttl" value={ttl} />
            </div>

            <div>
              <Label hint="Granted later, on the device">Requested capabilities</Label>
              <div className="space-y-2">
                {capabilities.map((cap) => (
                  <Checkbox
                    key={cap.key}
                    name="capabilities"
                    checked={caps.includes(cap.key)}
                    onChange={(on) => toggleCap(cap.key, on)}
                    label={
                      <span className="flex flex-wrap items-center gap-2">
                        {CAPABILITY_LABELS[cap.key]}
                        {cap.requiresApp ? (
                          <span className="rounded border border-amber-400/25 bg-amber-400/10 px-1.5 py-px text-[9px] font-semibold uppercase tracking-wider text-amber-300">
                            needs companion
                          </span>
                        ) : null}
                      </span>
                    }
                    description={cap.description}
                  />
                ))}
              </div>
              {caps.map((c) => (
                <input key={c} type="hidden" name="capabilities" value={c} />
              ))}
            </div>

            <FieldError>{createState.error}</FieldError>

            <div className="flex flex-wrap items-center gap-3">
              <Button type="submit" loading={creating} icon={<KeyRound className="size-4" />}>
                Generate session code
              </Button>
              <span className="inline-flex items-center gap-1.5 text-[11px] text-slate-500">
                <Timer className="size-3" /> Nothing is recorded until consent is granted
              </span>
            </div>
          </form>
        )
      ) : (
        <form action={joinAction} className="space-y-4">
          <div>
            <Label htmlFor="join-code" hint="8 characters">
              Session code
            </Label>
            <Input
              id="join-code"
              name="code"
              value={code}
              onChange={(e) => setCode(formatSessionCode(e.target.value))}
              placeholder="XXXX-XXXX"
              autoComplete="off"
              autoCapitalize="characters"
              spellCheck={false}
              className="h-12 font-mono text-lg tracking-[0.2em]"
              required
            />
          </div>
          <div>
            <Label>Joining as</Label>
            <div className="flex gap-2">
              {(["device_owner", "support_agent"] as const).map((r) => (
                <button
                  key={r}
                  type="button"
                  onClick={() => setRole(r)}
                  className={cn(
                    "flex-1 rounded-lg border px-3 py-2 text-[12px] font-medium transition",
                    role === r
                      ? "border-brand-400/40 bg-brand-400/10 text-brand-200"
                      : "border-white/[0.07] text-slate-400 hover:border-white/[0.15]",
                  )}
                >
                  {r === "device_owner" ? "Device owner" : "Support agent"}
                </button>
              ))}
            </div>
            <input type="hidden" name="role" value={role} />
          </div>
          <FieldError>{joinState.error}</FieldError>
          <Button type="submit" loading={joining} icon={<ArrowRight className="size-4" />}>
            Join session
          </Button>
          <p className="text-[11px] leading-relaxed text-slate-500">
            You will land in the session room first. The device owner approves each
            capability there — joining never grants access on its own.
          </p>
        </form>
      )}
    </div>
  );
}
