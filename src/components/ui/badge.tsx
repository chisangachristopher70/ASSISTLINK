import type { ReactNode } from "react";
import { cn } from "@/lib/utils";
import type { SessionStatus } from "@/lib/domain";
import { STATUS_LABELS } from "@/lib/domain";

export type BadgeTone =
  | "neutral"
  | "brand"
  | "success"
  | "warning"
  | "danger"
  | "muted";

const toneClasses: Record<BadgeTone, string> = {
  neutral: "border-white/10 bg-white/[0.05] text-slate-300",
  brand: "border-brand-400/30 bg-brand-400/10 text-brand-200",
  success: "border-emerald-400/25 bg-emerald-400/10 text-emerald-300",
  warning: "border-amber-400/25 bg-amber-400/10 text-amber-300",
  danger: "border-rose-400/25 bg-rose-400/10 text-rose-300",
  muted: "border-white/[0.06] bg-transparent text-slate-500",
};

export function Badge({
  tone = "neutral",
  className,
  children,
  dot,
}: {
  tone?: BadgeTone;
  className?: string;
  children: ReactNode;
  dot?: boolean;
}) {
  return (
    <span
      className={cn(
        "inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 text-[11px] font-medium tracking-wide",
        toneClasses[tone],
        className,
      )}
    >
      {dot ? (
        <span
          className={cn("size-1.5 shrink-0 rounded-full bg-current", {
            "animate-pulse": tone === "brand" || tone === "success",
          })}
        />
      ) : null}
      {children}
    </span>
  );
}

export const statusTone: Record<SessionStatus, BadgeTone> = {
  waiting: "warning",
  pending_approval: "brand",
  active: "success",
  paused: "warning",
  ended: "neutral",
  expired: "muted",
};

export function SessionStatusBadge({
  status,
  className,
}: {
  status: SessionStatus;
  className?: string;
}) {
  return (
    <Badge tone={statusTone[status]} dot={status === "active" || status === "pending_approval"} className={className}>
      {STATUS_LABELS[status]}
    </Badge>
  );
}
