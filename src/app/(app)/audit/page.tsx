import { Suspense } from "react";
import Link from "next/link";
import {
  CheckCircle2,
  Copy,
  FileClock,
  Hash,
  ShieldAlert,
  ShieldCheck,
} from "lucide-react";
import { requireAuth } from "@/server/auth";
import * as data from "@/server/data";
import { Topbar } from "@/components/app-shell/topbar";
import { Card, CardHeader, StatCard, EmptyState } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { relativeTime } from "@/lib/utils";
import { AuditFilter } from "@/components/audit/audit-filter";
import type { EventSeverity } from "@/lib/domain";

export const metadata = { title: "Security log" };

const severityTone: Record<EventSeverity, "neutral" | "brand" | "warning" | "danger"> = {
  info: "neutral",
  notice: "brand",
  warning: "warning",
  critical: "danger",
};

export default function AuditPage() {
  return (
    <Suspense fallback={<div className="min-h-svh" />}>
      <AuditContent />
    </Suspense>
  );
}

async function AuditContent() {
  const auth = await requireAuth();
  if (!auth) return null;
  const [audit, { events, now }] = await Promise.all([
    data.verifyAudit(auth),
    data.listEvents(auth),
  ]);
  const warnings = events.filter((e) => e.severity === "warning" || e.severity === "critical");
  const uniqueTypes = new Set(events.map((e) => e.type)).size;

  return (
    <>
      <Topbar
        title="Security log"
        subtitle="Append-only event trail with SHA-256 hash chain"
        user={auth.user}
        recent={events}
      />
      <main className="mx-auto w-full max-w-7xl flex-1 space-y-6 px-4 py-6 sm:px-6">
        <section className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
          <StatCard
            label="Events retained"
            value={events.length}
            hint={`${uniqueTypes} distinct event types`}
            icon={<FileClock className="size-4" />}
          />
          <StatCard
            label="Chain integrity"
            value={audit.chain_valid ? "Verified" : "Broken"}
            hint={
              audit.chain_valid
                ? `${audit.checked_events} links checked`
                : "A stored event failed verification"
            }
            icon={audit.chain_valid ? <ShieldCheck className="size-4" /> : <ShieldAlert className="size-4" />}
            tone={audit.chain_valid ? "good" : "warn"}
          />
          <StatCard
            label="Warnings"
            value={warnings.length}
            hint={warnings.length === 0 ? "Nothing needs review" : "Review below"}
            icon={<ShieldAlert className="size-4" />}
            tone={warnings.length > 0 ? "warn" : "default"}
          />
          <StatCard
            label="Append-only"
            value="Enforced"
            hint="UPDATE/DELETE blocked by trigger"
            icon={<Hash className="size-4" />}
          />
        </section>

        <Card>
          <CardHeader
            title="Verification"
            description="Each event stores the previous event's hash; recomputing the chain detects tampering"
            action={
              audit.chain_valid ? (
                <Badge tone="success">
                  <CheckCircle2 className="size-3" /> chain intact
                </Badge>
              ) : (
                <Badge tone="danger">
                  <ShieldAlert className="size-3" /> chain broken
                </Badge>
              )
            }
          />
          <div className="grid gap-4 p-5 lg:grid-cols-[1fr_1fr]">
            <div className="rounded-xl border border-white/[0.07] bg-ink-950/60 p-4">
              <p className="text-[10px] font-semibold uppercase tracking-wider text-slate-500">
                Verification result
              </p>
              <p className="mt-1.5 text-[12px] leading-relaxed text-slate-400">
                {audit.chain_valid
                  ? `All ${audit.checked_events} session events link correctly to their predecessor. Any future edit, deletion or insertion will break verification.`
                  : `Verification failed at event ${audit.chain_broken_at ?? "unknown"}. Preserve the log and investigate before trusting these entries.`}
              </p>
            </div>
            <div className="rounded-xl border border-white/[0.07] bg-ink-950/60 p-4">
              <p className="text-[10px] font-semibold uppercase tracking-wider text-slate-500">
                Latest chain head
              </p>
              <div className="mt-2 flex items-center gap-2">
                <code className="overflow-hidden text-ellipsis font-mono text-[10.5px] text-brand-300">
                  {events[0]?.hash ?? "—"}
                </code>
              </div>
              <p className="mt-1.5 text-[11px] text-slate-500">
                {events[0]
                  ? `${events[0].type} · ${relativeTime(events[0].created_at, now)}`
                  : "No events recorded yet"}
              </p>
            </div>
          </div>
        </Card>

        <Card>
          <CardHeader
            title="Event stream"
            description="Newest first · filter by severity or type"
          />
          {events.length === 0 ? (
            <EmptyState
              icon={<FileClock className="size-5" />}
              title="No events yet"
              description="Sign-in, session creation, consent changes and file actions all append here."
            />
          ) : (
            <AuditFilter events={events} severityTone={severityTone} />
          )}
        </Card>

        <p className="flex items-center gap-1.5 text-[11px] text-slate-600">
          <Copy className="size-3" />
          Looking for a specific session? Open it from{" "}
          <Link href="/sessions" className="text-brand-300 hover:text-brand-200">
            Sessions
          </Link>{" "}
          to see its scoped trail.
        </p>
      </main>
    </>
  );
}
