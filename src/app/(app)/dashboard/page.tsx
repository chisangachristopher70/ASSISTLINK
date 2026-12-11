import Link from "next/link";
import { Suspense } from "react";
import {
  Activity,
  ArrowRight,
  CheckCircle2,
  Clock,
  FileUp,
  Radio,
  ShieldCheck,
  Smartphone,
  TriangleAlert,
} from "lucide-react";
import { requireAuth } from "@/server/auth";
import * as data from "@/server/data";
import { Topbar } from "@/components/app-shell/topbar";
import { Card, CardHeader, StatCard, EmptyState } from "@/components/ui/card";
import { LinkButton } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { SessionListItem } from "@/components/session/session-list-item";
import { QuickStart } from "@/components/session/quick-start";
import { formatDuration } from "@/lib/utils";
import { backendKind } from "@/server/store";
import { MILESTONES } from "@/lib/platform";

export const metadata = { title: "Overview" };

export default function DashboardPage() {
  return (
    <Suspense fallback={<div className="min-h-svh" />}>
      <DashboardContent />
    </Suspense>
  );
}

async function DashboardContent() {
  const auth = await requireAuth();
  if (!auth) return null;
  const [{ sessions: sessionsRaw, now }, stats, { events }, devices] = await Promise.all([
    data.listSessions(auth),
    data.dashboardStats(auth),
    data.listEvents(auth),
    data.listDevices(auth),
  ]);
  const sessions = sessionsRaw;
  const active = sessions.filter((s) => ["waiting", "pending_approval", "active", "paused"].includes(s.status));
  const recent = sessions.filter((s) => !active.includes(s)).slice(0, 5);
  const first = auth.user.name.split(" ")[0];
  const demo = backendKind() === "memory";

  return (
    <>
      <Topbar
        title={`Welcome back, ${first}`}
        subtitle={demo ? "Local demo backend · sessions reset on restart" : "Supabase backend · audited sessions"}
        user={auth.user}
        recent={events}
      />
      <main className="mx-auto w-full max-w-7xl flex-1 space-y-6 px-4 py-6 sm:px-6">
        <section className="grid gap-4 md:grid-cols-2 xl:grid-cols-4">
          <StatCard
            label="Live sessions"
            value={stats.active_sessions}
            hint={`${stats.total_sessions} total lifetime`}
            icon={<Radio className="size-4" />}
            tone={stats.active_sessions > 0 ? "good" : "default"}
          />
          <StatCard
            label="Support time"
            value={formatDuration(stats.duration_seconds)}
            hint="Across all your sessions"
            icon={<Clock className="size-4" />}
          />
          <StatCard
            label="Files exchanged"
            value={stats.files_shared}
            hint={stats.pending_files > 0 ? `${stats.pending_files} awaiting approval` : "Every file approval-gated"}
            icon={<FileUp className="size-4" />}
            tone={stats.pending_files > 0 ? "warn" : "default"}
          />
          <StatCard
            label="Security events (24h)"
            value={stats.events_24h}
            hint={stats.warnings_24h > 0 ? `${stats.warnings_24h} warnings to review` : "No warnings"}
            icon={<ShieldCheck className="size-4" />}
            tone={stats.warnings_24h > 0 ? "warn" : "good"}
          />
        </section>

        <div className="grid gap-6 lg:grid-cols-[1.55fr_1fr]">
          <div className="space-y-6">
            <Card>
              <CardHeader
                eyebrow="Start here"
                title="Open a support session"
                description="Share a temporary code. Nothing is captured until the device owner approves, on their own screen."
              />
              <div className="p-5">
                <QuickStart />
              </div>
            </Card>

            <Card>
              <CardHeader
                title="Active sessions"
                description={
                  active.length > 0
                    ? `${active.length} session${active.length === 1 ? "" : "s"} still open`
                    : "No open sessions right now"
                }
                action={
                  <LinkButton href="/sessions" variant="ghost" size="sm" className="text-brand-300">
                    All sessions <ArrowRight className="size-3.5" />
                  </LinkButton>
                }
              />
              {active.length === 0 ? (
                <EmptyState
                  icon={<Radio className="size-5" />}
                  title="Nothing live"
                  description="Create a session above, or ask the person you're helping for their code on the Sessions page."
                />
              ) : (
                <div className="divide-y divide-white/[0.04]">
                  {active.map((session) => (
                    <SessionListItem key={session.id} session={session} now={now} />
                  ))}
                </div>
              )}
            </Card>

            <Card>
              <CardHeader title="Recent history" description="Closed and expired sessions are kept for audit" />
              {recent.length === 0 ? (
                <EmptyState
                  icon={<Activity className="size-5" />}
                  title="No history yet"
                  description="Completed sessions appear here with their full security trail."
                />
              ) : (
                <div className="divide-y divide-white/[0.04]">
                  {recent.map((session) => (
                    <SessionListItem key={session.id} session={session} now={now} />
                  ))}
                </div>
              )}
            </Card>
          </div>

          <div className="space-y-6">
            <Card>
              <CardHeader title="Readiness" description="What this device can actually do" />
              <ul className="divide-y divide-white/[0.04]">
                {[
                  {
                    label: "Web console & session codes",
                    ok: true,
                    detail: "Ready in this browser",
                  },
                  {
                    label: "Browser screen-share demo",
                    ok: true,
                    detail: "WebRTC getDisplayMedia · Chrome, Edge, Firefox",
                  },
                  {
                    label: "Android native capture",
                    ok: devices.length > 0,
                    detail:
                      devices.length > 0
                        ? `${devices.length} device record${devices.length === 1 ? "" : "s"} — pair the companion app`
                        : "Requires the Kotlin companion app",
                  },
                  {
                    label: "Input assistance",
                    ok: false,
                    detail: "Requires AccessibilityService enabled on the target device",
                  },
                ].map((row) => (
                  <li key={row.label} className="flex items-start gap-3 px-5 py-3.5">
                    {row.ok ? (
                      <CheckCircle2 className="mt-0.5 size-4 shrink-0 text-emerald-400" />
                    ) : (
                      <TriangleAlert className="mt-0.5 size-4 shrink-0 text-amber-400" />
                    )}
                    <div className="min-w-0">
                      <p className="text-[13px] font-medium text-slate-200">{row.label}</p>
                      <p className="text-[11px] leading-relaxed text-slate-500">{row.detail}</p>
                    </div>
                    <Badge tone={row.ok ? "success" : "warning"} className="ml-auto shrink-0">
                      {row.ok ? "Ready" : "Needs app"}
                    </Badge>
                  </li>
                ))}
              </ul>
              <div className="border-t border-white/[0.06] p-4">
                <LinkButton href="/devices" variant="secondary" size="sm" className="w-full">
                  <Smartphone className="size-3.5" /> Manage devices
                </LinkButton>
              </div>
            </Card>

            <Card>
              <CardHeader title="Delivery status" description="Honest view of what is shipped" />
              <ul className="space-y-3 p-5">
                {MILESTONES.map((m) => {
                  const done = m.items.filter((i) => i.state === "done").length;
                  const pct = Math.round((done / m.items.length) * 100);
                  return (
                    <li key={m.key}>
                      <div className="flex items-center justify-between gap-3">
                        <span className="text-[12px] font-medium text-slate-300">{m.title.split("—")[0].trim()}</span>
                        <span className="text-[10px] tabular-nums text-slate-500">{pct}%</span>
                      </div>
                      <div className="mt-1.5 h-1.5 overflow-hidden rounded-full bg-white/[0.05]">
                        <div
                          className="h-full rounded-full bg-gradient-to-r from-brand-500 to-brand-300"
                          style={{ width: `${pct}%` }}
                        />
                      </div>
                    </li>
                  );
                })}
              </ul>
              <div className="border-t border-white/[0.06] px-5 py-3">
                <Link href="/how-it-works" className="text-[11px] text-brand-300 hover:text-brand-200">
                  Full milestone &amp; limitation detail →
                </Link>
              </div>
            </Card>
          </div>
        </div>
      </main>
    </>
  );
}
