"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import {
  ArrowLeft,
  CircleStop,
  Clock3,
  Copy,
  Check,
  FileClock,
  Pause,
  Play,
  ShieldCheck,
  UserRound,
  Wifi,
  WifiOff,
  Smartphone,
  ScrollText,
} from "lucide-react";
import { Button, LinkButton } from "@/components/ui/button";
import { Badge, SessionStatusBadge } from "@/components/ui/badge";
import { Card, CardBody, CardHeader } from "@/components/ui/card";
import { cn, formatDuration, relativeTime, timeUntil } from "@/lib/utils";
import type { SecurityEvent, SessionWithParticipants } from "@/lib/domain";
import { CAPABILITY_LABELS } from "@/lib/domain";
import { ScreenStage } from "./screen-stage";
import { ConsentPanel } from "./consent-panel";
import { FilePanel } from "./file-panel";
import { RemoteInputPanel } from "./remote-input-panel";
import { endAction, pauseAction } from "@/app/actions/sessions";

type Tab = "live" | "consent" | "files" | "activity";

export function SessionRoom({
  session,
  selfId,
  initialEvents,
}: {
  session: SessionWithParticipants;
  selfId: string;
  initialEvents: SecurityEvent[];
}) {
  const router = useRouter();
  const [tab, setTab] = useState<Tab>("live");
  const [now, setNow] = useState(() => Date.now());
  const [events, setEvents] = useState<SecurityEvent[]>(initialEvents);
  const [copied, setCopied] = useState(false);
  const [ending, setEnding] = useState(false);
  const [pausing, setPausing] = useState(false);
  const [confirmEnd, setConfirmEnd] = useState(false);
  const copyTimer = useRef<ReturnType<typeof setTimeout> | null>(null);

  const me = session.participants.find((p) => p.user_id === selfId);
  const isOwner = me?.role === "device_owner";
  const other = session.participants.find((p) => p.user_id !== selfId);
  const closed = session.status === "ended" || session.status === "expired";
  const paused = session.status === "paused";

  useEffect(() => {
    const t = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(t);
  }, []);

  const refresh = useCallback(() => router.refresh(), [router]);

  const loadEvents = useCallback(async () => {
    const res = await fetch(`/api/sessions/${session.id}/events`, { cache: "no-store" });
    if (res.ok) {
      const data = (await res.json()) as { events: SecurityEvent[] };
      setEvents(data.events);
    }
  }, [session.id]);

  useEffect(() => {
    if (closed) return;
    const t = setInterval(() => void loadEvents(), 6000);
    return () => clearInterval(t);
  }, [closed, loadEvents]);

  // Auto-close the room when the TTL runs out.
  const remaining = timeUntil(session.expires_at, now);
  useEffect(() => {
    if (!closed && remaining === 0) {
      const t = setTimeout(() => router.refresh(), 1200);
      return () => clearTimeout(t);
    }
  }, [closed, remaining, router]);

  async function copyCode() {
    try {
      await navigator.clipboard.writeText(session.code);
      setCopied(true);
      if (copyTimer.current) clearTimeout(copyTimer.current);
      copyTimer.current = setTimeout(() => setCopied(false), 1600);
    } catch {
      setCopied(false);
    }
  }

  async function togglePause() {
    setPausing(true);
    try {
      await pauseAction(session.id, !paused);
      router.refresh();
      await loadEvents();
    } finally {
      setPausing(false);
    }
  }

  async function end() {
    setEnding(true);
    try {
      await endAction(session.id);
      router.refresh();
      await loadEvents();
      setConfirmEnd(false);
    } finally {
      setEnding(false);
    }
  }

  const tabs: { key: Tab; label: string; icon: typeof Wifi }[] = [
    { key: "live", label: "Live view", icon: Wifi },
    { key: "consent", label: "Consent", icon: ShieldCheck },
    { key: "files", label: "Files", icon: ScrollText },
    { key: "activity", label: "Activity", icon: FileClock },
  ];

  return (
    <div className="mx-auto w-full max-w-7xl flex-1 px-4 py-6 sm:px-6">
      <div className="mb-5 flex flex-col gap-4">
        <div className="flex items-center justify-between gap-3">
          <Link
            href="/sessions"
            className="inline-flex items-center gap-1.5 text-[12px] text-slate-500 transition hover:text-slate-300"
          >
            <ArrowLeft className="size-3.5" /> All sessions
          </Link>
          <div className="flex items-center gap-2">
            {!closed && isOwner ? (
              <Button
                variant="secondary"
                size="sm"
                loading={pausing}
                onClick={togglePause}
                icon={paused ? <Play className="size-3.5" /> : <Pause className="size-3.5" />}
              >
                {paused ? "Resume session" : "Pause session"}
              </Button>
            ) : null}
            {!closed ? (
              <Button
                variant="danger"
                size="sm"
                onClick={() => setConfirmEnd(true)}
                icon={<CircleStop className="size-3.5" />}
              >
                Disconnect
              </Button>
            ) : (
              <LinkButton href="/sessions" variant="secondary" size="sm">
                Back to sessions
              </LinkButton>
            )}
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-x-4 gap-y-3 rounded-2xl border border-white/[0.07] bg-ink-900/60 px-4 py-3.5">
          <div className="flex items-center gap-2.5">
            <button
              type="button"
              onClick={copyCode}
              className="group inline-flex items-center gap-2 rounded-xl border border-white/10 bg-ink-950/70 px-3.5 py-2 font-mono text-[15px] font-semibold tracking-[0.16em] text-white transition hover:border-brand-400/40"
              title="Copy session code"
            >
              {session.code}
              {copied ? (
                <Check className="size-3.5 text-emerald-400" />
              ) : (
                <Copy className="size-3.5 text-slate-500 group-hover:text-brand-300" />
              )}
            </button>
            <SessionStatusBadge status={session.status} />
            {session.demo ? (
              <Badge tone="neutral" className="hidden sm:inline-flex">
                demo backend
              </Badge>
            ) : null}
          </div>

          <div className="flex flex-wrap items-center gap-4 text-[11px] text-slate-400">
            <span className="inline-flex items-center gap-1.5">
              <Clock3 className="size-3" />
              {closed ? (
                <>closed {session.ended_at ? relativeTime(session.ended_at, now) : ""}</>
              ) : (
                <>
                  expires in{" "}
                  <span className="font-mono tabular-nums text-slate-200">
                    {formatDuration(remaining)}
                  </span>
                </>
              )}
            </span>
            <span className="inline-flex items-center gap-1.5">
              {other?.presence === "online" ? (
                <Wifi className="size-3 text-emerald-400" />
              ) : (
                <WifiOff className="size-3 text-slate-500" />
              )}
              {other
                ? `${other.display_name} · ${other.presence}`
                : "Waiting for the second participant"}
            </span>
            <span className="hidden items-center gap-1.5 sm:inline-flex">
              <UserRound className="size-3" />
              {isOwner ? "You are the device owner" : "You are the support agent"}
            </span>
            <span className="hidden items-center gap-1.5 md:inline-flex">
              <Smartphone className="size-3" />
              {me?.device_name}
            </span>
          </div>

          <div className="ml-auto flex flex-wrap items-center gap-1.5">
            {session.requested_capabilities.map((capability) => {
              const grant = session.consents.find((c) => c.capability === capability);
              const state = grant?.state ?? "not_requested";
              return (
                <span
                  key={capability}
                  className={cn(
                    "inline-flex items-center gap-1 rounded-md border px-1.5 py-0.5 text-[9px] font-medium uppercase tracking-wide",
                    state === "granted"
                      ? "border-emerald-400/25 bg-emerald-400/10 text-emerald-300"
                      : "border-white/[0.08] text-slate-500",
                  )}
                  title={`${CAPABILITY_LABELS[capability]}: ${state}`}
                >
                  {CAPABILITY_LABELS[capability].split(" ")[0]}
                  <span className="opacity-70">
                    {state === "granted" ? "on" : state === "denied" ? "off" : "pending"}
                  </span>
                </span>
              );
            })}
          </div>
        </div>
      </div>

      {closed ? (
        <div className="mb-5 flex items-start gap-3 rounded-2xl border border-white/[0.08] bg-white/[0.02] px-4 py-3.5">
          <CircleStop className="mt-0.5 size-4 shrink-0 text-slate-400" />
          <div className="text-[12px] leading-relaxed text-slate-400">
            <p className="font-medium text-slate-200">
              This session is {session.status}.
              {session.end_reason ? ` Reason: ${session.end_reason.replaceAll("_", " ")}.` : ""}
            </p>
            <p className="mt-0.5">
              Every stream, consent and file action below is retained in the security log. Nothing
              is still connected.
            </p>
          </div>
        </div>
      ) : null}

      <div className="mb-5 flex gap-1 overflow-x-auto rounded-xl border border-white/[0.07] bg-ink-900/50 p-1">
        {tabs.map(({ key, label, icon: Icon }) => (
          <button
            key={key}
            type="button"
            onClick={() => setTab(key)}
            className={cn(
              "inline-flex items-center gap-1.5 rounded-lg px-3.5 py-2 text-[12px] font-medium transition",
              tab === key ? "bg-white/[0.07] text-white" : "text-slate-500 hover:text-slate-300",
            )}
          >
            <Icon className="size-3.5" />
            {label}
            {key === "files" ? null : null}
          </button>
        ))}
      </div>

      {tab === "live" ? (
        <div className="grid gap-5 lg:grid-cols-[1.6fr_1fr]">
          <div className="space-y-5">
            <Card className="overflow-hidden">
              <CardBody>
                <ScreenStage
                  session={session}
                  selfId={selfId}
                  isOwner={isOwner}
                  paused={paused}
                  onAudit={() => void loadEvents()}
                />
              </CardBody>
            </Card>

            {!other ? (
              <Card className="border-brand-400/25 bg-brand-400/[0.04]">
                <CardBody className="flex items-start gap-3">
                  <ShieldCheck className="mt-0.5 size-4 shrink-0 text-brand-300" />
                  <div className="text-[12px] leading-relaxed text-slate-300">
                    <p className="font-medium text-white">Share the code to begin</p>
                    <p className="mt-0.5 text-slate-400">
                      The other person joins from{" "}
                      <span className="font-mono text-slate-300">/sessions → Join with a code</span>{" "}
                      and picks{" "}
                      {isOwner ? "“support agent”" : "“device owner”"}. You can keep this page open.
                    </p>
                  </div>
                </CardBody>
              </Card>
            ) : null}
          </div>

          <div className="space-y-5">
            <Card>
              <CardHeader
                title="Participants"
                description="Both identities are shown before consent"
              />
              <ul className="divide-y divide-white/[0.04]">
                {[me, other].filter(Boolean).map((participant) => (
                  <li key={participant!.id} className="flex items-center gap-3 px-5 py-3.5">
                    <span className="flex size-9 items-center justify-center rounded-full bg-gradient-to-br from-brand-400/25 to-brand-600/15 text-[12px] font-semibold text-brand-100">
                      {participant!.display_name.slice(0, 1).toUpperCase()}
                    </span>
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-[13px] font-medium text-slate-200">
                        {participant!.display_name}
                        {participant!.user_id === selfId ? (
                          <span className="ml-1.5 text-[10px] text-slate-500">(you)</span>
                        ) : null}
                      </p>
                      <p className="truncate text-[11px] text-slate-500">
                        {participant!.role === "device_owner" ? "Device owner" : "Support agent"} ·{" "}
                        {participant!.device_name} · {participant!.platform}
                      </p>
                    </div>
                    <Badge
                      tone={
                        participant!.presence === "online"
                          ? "success"
                          : participant!.presence === "stale"
                            ? "warning"
                            : "muted"
                      }
                      dot
                    >
                      {participant!.presence}
                    </Badge>
                  </li>
                ))}
                {!other ? (
                  <li className="flex items-center gap-3 px-5 py-3.5 opacity-60">
                    <span className="flex size-9 items-center justify-center rounded-full border border-dashed border-white/15 text-[12px] text-slate-500">
                      ?
                    </span>
                    <div>
                      <p className="text-[13px] text-slate-400">Not joined yet</p>
                      <p className="text-[11px] text-slate-600">Code {session.code} is waiting</p>
                    </div>
                  </li>
                ) : null}
              </ul>
            </Card>

            <Card>
              <CardHeader title="Session security" description="What is enforced right now" />
              <ul className="space-y-2.5 p-5 text-[12px] text-slate-400">
                {[
                  "WebRTC media is encrypted in transit (DTLS-SRTP)",
                  "Signalling authorised per session participant",
                  "Consent required for every capability",
                  "Automatic disconnect at expiry",
                  "Every action appended to the audit hash chain",
                ].map((item) => (
                  <li key={item} className="flex items-start gap-2">
                    <Check className="mt-0.5 size-3.5 shrink-0 text-emerald-400" />
                    {item}
                  </li>
                ))}
              </ul>
              <div className="border-t border-white/[0.06] px-5 py-3">
                <button
                  type="button"
                  onClick={() => setTab("activity")}
                  className="text-[11px] text-brand-300 hover:text-brand-200"
                >
                  Inspect the event chain →
                </button>
              </div>
            </Card>
          </div>
        </div>
      ) : null}

      {tab === "consent" ? (
        <div className="grid gap-5 lg:grid-cols-[1.4fr_1fr]">
          <Card>
            <CardHeader
              title="Consent controls"
              description={
                isOwner
                  ? "You decide what this session may do. Changes are logged immediately."
                  : "The device owner controls these. You cannot grant consent for them."
              }
            />
            <ConsentPanel session={session} isOwner={isOwner} onRefresh={refresh} />
          </Card>
          <div className="space-y-5">
            <RemoteInputPanel session={session} isOwner={isOwner} />
            <Card>
              <CardHeader title="Why per-capability?" description="Least privilege by design" />
              <CardBody className="text-[12px] leading-relaxed text-slate-400">
                Seeing a screen does not imply permission to tap on it, and neither implies
                permission to receive files. Each capability is granted, paused and revoked
                independently so a support conversation can stay minimal.
              </CardBody>
            </Card>
          </div>
        </div>
      ) : null}

      {tab === "files" ? (
        <div className="grid gap-5 lg:grid-cols-[1.4fr_1fr]">
          <Card>
            <CardHeader
              title="Files"
              description="Approval-gated exchange · SHA-256 recorded for every file"
            />
            <FilePanel
              sessionId={session.id}
              selfId={selfId}
              active={session.status === "active"}
              onAudit={() => void loadEvents()}
            />
          </Card>
          <Card>
            <CardHeader title="File policy" />
            <CardBody className="space-y-2 text-[12px] leading-relaxed text-slate-400">
              <p>• 25 MB per file, validated on the client and the server.</p>
              <p>• Executables, scripts and APKs are rejected outright.</p>
              <p>• The recipient must approve before any bytes are released.</p>
              <p>
                • On Supabase, objects live in a private bucket and downloads use 60-second signed
                URLs.
              </p>
              <p>• Every upload, approval and download is written to the audit chain.</p>
            </CardBody>
          </Card>
        </div>
      ) : null}

      {tab === "activity" ? (
        <div className="grid gap-5 lg:grid-cols-[1.5fr_1fr]">
          <Card>
            <CardHeader
              title="Session activity"
              description={`${events.length} event${events.length === 1 ? "" : "s"} · newest first`}
              action={
                <Button size="sm" variant="ghost" onClick={() => void loadEvents()}>
                  Refresh
                </Button>
              }
            />
            <EventTimeline events={events} />
          </Card>
          <Card>
            <CardHeader title="Hash chain" description="Each event signs the previous one" />
            <CardBody className="space-y-2 text-[12px] leading-relaxed text-slate-400">
              <p>
                Every event stores <span className="font-mono text-[11px]">prev_hash</span> and its
                own <span className="font-mono text-[11px]">hash</span> = SHA-256(prev ‖ payload).
                Deleting or editing a row breaks verification for everything after it.
              </p>
              <div className="rounded-lg border border-white/[0.07] bg-ink-950/60 p-3 font-mono text-[10px] leading-relaxed text-slate-500">
                {events[0] ? (
                  <>
                    latest {events[0].hash.slice(0, 40)}…
                    <br />
                    prev&nbsp;&nbsp; {events[0].prev_hash.slice(0, 40)}…
                  </>
                ) : (
                  "no events yet"
                )}
              </div>
              <LinkButton href="/audit" variant="secondary" size="sm" className="mt-2 w-full">
                Verify full audit trail
              </LinkButton>
            </CardBody>
          </Card>
        </div>
      ) : null}

      {confirmEnd ? (
        <div className="fixed inset-0 z-50 flex items-end justify-center bg-ink-950/80 p-4 backdrop-blur-sm sm:items-center">
          <div className="w-full max-w-md overflow-hidden rounded-2xl border border-white/10 bg-ink-900 shadow-2xl animate-fade-up">
            <div className="p-5">
              <h3 className="text-base font-semibold text-white">Disconnect this session?</h3>
              <p className="mt-1.5 text-[12px] leading-relaxed text-slate-400">
                Both participants are disconnected immediately, streaming stops, and no further
                consent can be granted. This action is logged and cannot be undone.
              </p>
            </div>
            <div className="flex justify-end gap-2 border-t border-white/[0.06] px-5 py-4">
              <Button variant="ghost" onClick={() => setConfirmEnd(false)}>
                Keep session
              </Button>
              <Button variant="danger" loading={ending} onClick={end} icon={<CircleStop className="size-4" />}>
                Disconnect now
              </Button>
            </div>
          </div>
        </div>
      ) : null}
    </div>
  );
}

function EventTimeline({ events }: { events: SecurityEvent[] }) {
  if (events.length === 0) {
    return (
      <div className="px-5 py-10 text-center text-[12px] text-slate-500">
        No events recorded for this session yet.
      </div>
    );
  }
  const tone: Record<string, string> = {
    info: "bg-slate-500",
    notice: "bg-brand-400",
    warning: "bg-amber-400",
    critical: "bg-rose-400",
  };
  return (
    <ol className="max-h-[560px] divide-y divide-white/[0.04] overflow-y-auto">
      {events.map((event) => (
        <li key={event.id} className="flex gap-3 px-5 py-3">
          <span className={cn("mt-1.5 size-1.5 shrink-0 rounded-full", tone[event.severity])} />
          <div className="min-w-0 flex-1">
            <p className="text-[12px] text-slate-200">{event.summary}</p>
            <p className="mt-0.5 text-[10px] text-slate-500">
              {event.actor_label} · {new Date(event.created_at).toLocaleTimeString()} ·{" "}
              <span className="font-mono">{event.type}</span>
            </p>
          </div>
          <span className="shrink-0 font-mono text-[9px] text-slate-700" title={event.hash}>
            {event.hash.slice(0, 8)}
          </span>
        </li>
      ))}
    </ol>
  );
}
