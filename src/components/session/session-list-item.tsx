import Link from "next/link";
import { ArrowUpRight, Clock3, Users } from "lucide-react";
import { SessionStatusBadge } from "@/components/ui/badge";
import { formatDuration, relativeTime } from "@/lib/utils";
import type { SessionWithParticipants } from "@/lib/domain";
import { CAPABILITY_LABELS } from "@/lib/domain";

export function SessionListItem({
  session,
  now,
}: {
  session: SessionWithParticipants;
  /** Server-supplied clock. Keeps render pure and listing consistent. */
  now: number;
}) {
  const owner = session.participants.find((p) => p.role === "device_owner");
  const agent = session.participants.find((p) => p.role === "support_agent");
  const running = session.status === "active" || session.status === "paused";
  const elapsed = Math.max(0, (now - new Date(session.created_at).getTime()) / 1000);
  const remaining = Math.round((new Date(session.expires_at).getTime() - now) / 1000);

  return (
    <Link
      href={`/sessions/${session.id}`}
      className="group flex items-center gap-4 px-5 py-4 transition hover:bg-white/[0.03]"
    >
      <div className="relative flex size-10 shrink-0 items-center justify-center rounded-xl border border-white/[0.08] bg-white/[0.02] text-slate-400">
        <span className="font-mono text-[11px] font-semibold tracking-tight text-slate-300">
          {session.code.slice(0, 2)}
        </span>
        <span
          className={`absolute -bottom-0.5 -right-0.5 size-2.5 rounded-full border-2 border-ink-900 ${
            session.status === "active"
              ? "bg-emerald-400"
              : session.status === "paused"
                ? "bg-amber-400"
                : session.status === "pending_approval"
                  ? "bg-brand-400"
                  : "bg-slate-600"
          }`}
        />
      </div>

      <div className="min-w-0 flex-1">
        <div className="flex flex-wrap items-center gap-2">
          <span className="font-mono text-[13px] font-semibold tracking-wider text-white">
            {session.code}
          </span>
          <SessionStatusBadge status={session.status} />
          {session.demo ? (
            <span className="rounded border border-white/[0.08] px-1.5 py-px text-[10px] text-slate-500">
              demo
            </span>
          ) : null}
        </div>
        <div className="mt-1 flex flex-wrap items-center gap-x-3 gap-y-0.5 text-[12px] text-slate-500">
          <span className="inline-flex items-center gap-1">
            <Users className="size-3" />
            {owner ? owner.display_name : "No owner yet"}
            <span className="text-slate-700">↔</span>
            {agent ? agent.display_name : "Waiting for support"}
          </span>
          <span className="hidden items-center gap-1 sm:inline-flex">
            <Clock3 className="size-3" />
            {running ? `${formatDuration(elapsed)} elapsed` : relativeTime(session.created_at, now)}
          </span>
          <span className="text-slate-600">
            {session.requested_capabilities.map((c) => CAPABILITY_LABELS[c].split(" ")[0]).join(" · ")}
          </span>
        </div>
      </div>

      <div className="hidden shrink-0 text-right sm:block">
        <div className="text-[11px] text-slate-500">
          {running ? "expires in" : session.ended_at ? "closed" : "window"}
        </div>
        <div className="text-[12px] font-medium tabular-nums text-slate-300">
          {running ? formatDuration(remaining) : session.ended_at ? relativeTime(session.ended_at, now) : formatDuration(remaining)}
        </div>
      </div>
      <ArrowUpRight className="size-4 shrink-0 text-slate-600 transition group-hover:text-brand-300" />
    </Link>
  );
}
