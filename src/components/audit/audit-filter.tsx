"use client";

import { useNowBucket } from "@/lib/use-now";

import { useMemo, useState } from "react";
import { Search } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Input } from "@/components/ui/field";
import { cn, relativeTime } from "@/lib/utils";
import type { EventSeverity, SecurityEvent } from "@/lib/domain";

export function AuditFilter({
  events,
  severityTone,
}: {
  events: SecurityEvent[];
  severityTone: Record<EventSeverity, "neutral" | "brand" | "warning" | "danger">;
}) {
  const now = useNowBucket();
  const [query, setQuery] = useState("");
  const [severity, setSeverity] = useState<EventSeverity | "all">("all");

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return events.filter((event) => {
      if (severity !== "all" && event.severity !== severity) return false;
      if (!q) return true;
      return (
        event.summary.toLowerCase().includes(q) ||
        event.type.toLowerCase().includes(q) ||
        event.actor_label.toLowerCase().includes(q) ||
        (event.session_code ?? "").toLowerCase().includes(q)
      );
    });
  }, [events, query, severity]);

  return (
    <div>
      <div className="flex flex-wrap items-center gap-2 border-b border-white/[0.06] px-5 py-3">
        <div className="relative min-w-48 flex-1">
          <Search className="pointer-events-none absolute left-3 top-1/2 size-3.5 -translate-y-1/2 text-slate-500" />
          <Input
            placeholder="Filter by summary, type, actor or code…"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            className="h-9 pl-8 text-[12px]"
          />
        </div>
        <div className="flex gap-1">
          {(["all", "info", "notice", "warning", "critical"] as const).map((level) => (
            <button
              key={level}
              type="button"
              onClick={() => setSeverity(level)}
              className={cn(
                "rounded-md px-2 py-1 text-[10.5px] font-medium capitalize transition",
                severity === level
                  ? "bg-white/[0.08] text-white"
                  : "text-slate-500 hover:text-slate-300",
              )}
            >
              {level}
            </button>
          ))}
        </div>
      </div>
      <ul className="max-h-[620px] divide-y divide-white/[0.04] overflow-y-auto">
        {filtered.length === 0 ? (
          <li className="px-5 py-10 text-center text-[12px] text-slate-500">
            No events match that filter.
          </li>
        ) : null}
        {filtered.map((event) => (
          <li key={event.id} className="px-5 py-3">
            <div className="flex flex-wrap items-center gap-2">
              <Badge tone={severityTone[event.severity]}>{event.severity}</Badge>
              <span className="font-mono text-[10.5px] text-slate-500">{event.type}</span>
              {event.session_code ? (
                <span className="font-mono text-[10.5px] text-brand-300/80">{event.session_code}</span>
              ) : null}
              <span className="ml-auto text-[10.5px] text-slate-600">
                {relativeTime(event.created_at, now)}
              </span>
            </div>
            <p className="mt-1 text-[12.5px] text-slate-200">{event.summary}</p>
            <p className="mt-0.5 text-[10.5px] text-slate-500">
              {event.actor_label} · {new Date(event.created_at).toLocaleString()}
            </p>
            {Object.keys(event.metadata).length > 0 ? (
              <pre className="mt-1.5 overflow-x-auto rounded-md border border-white/[0.05] bg-ink-950/60 px-2.5 py-1.5 font-mono text-[9.5px] leading-relaxed text-slate-500">
                {JSON.stringify(event.metadata)}
              </pre>
            ) : null}
            <p className="mt-1 truncate font-mono text-[9px] text-slate-700" title={event.hash}>
              {event.hash}
            </p>
          </li>
        ))}
      </ul>
      <div className="border-t border-white/[0.06] px-5 py-2.5 text-[10.5px] text-slate-600">
        Showing {filtered.length} of {events.length} events
      </div>
    </div>
  );
}
