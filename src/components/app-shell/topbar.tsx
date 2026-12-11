"use client";

import { useRouter } from "next/navigation";
import { useEffect, useRef, useState, useTransition } from "react";
import { Bell, ChevronDown, LogOut, Sparkles } from "lucide-react";
import { signOut } from "@/app/actions/auth";
import { initials } from "@/lib/utils";
import { Badge } from "@/components/ui/badge";
import type { SecurityEvent } from "@/lib/domain";

export function Topbar({
  title,
  subtitle,
  user,
  recent = [],
}: {
  title: string;
  subtitle?: string;
  user: { name: string; email: string };
  recent?: SecurityEvent[];
}) {
  const [menu, setMenu] = useState<"user" | "events" | null>(null);
  const [pending, startTransition] = useTransition();
  const router = useRouter();
  const ref = useRef<HTMLDivElement>(null);

  useEffect(() => {
    function onClick(e: MouseEvent) {
      if (ref.current && !ref.current.contains(e.target as Node)) setMenu(null);
    }
    document.addEventListener("mousedown", onClick);
    return () => document.removeEventListener("mousedown", onClick);
  }, []);

  return (
    <header className="sticky top-0 z-30 flex h-16 items-center justify-between gap-4 border-b border-white/[0.06] bg-ink-950/80 px-4 backdrop-blur-xl sm:px-6">
      <div className="min-w-0">
        <h1 className="truncate text-[15px] font-semibold tracking-tight text-white">{title}</h1>
        {subtitle ? <p className="truncate text-[12px] text-slate-500">{subtitle}</p> : null}
      </div>

      <div className="flex items-center gap-2" ref={ref}>
        <Badge tone="brand" className="hidden sm:inline-flex">
          <Sparkles className="size-3" /> Consent-first
        </Badge>

        <div className="relative">
          <button
            type="button"
            aria-label="Recent security events"
            onClick={() => setMenu(menu === "events" ? null : "events")}
            className="relative flex size-9 items-center justify-center rounded-xl border border-white/[0.07] text-slate-400 transition hover:bg-white/[0.05] hover:text-white"
          >
            <Bell className="size-4" />
            {recent.length > 0 ? (
              <span className="absolute right-2 top-2 size-1.5 rounded-full bg-brand-400 ring-2 ring-ink-950" />
            ) : null}
          </button>
          {menu === "events" ? (
            <div className="absolute right-0 top-11 w-80 overflow-hidden rounded-2xl border border-white/[0.08] bg-ink-900 shadow-2xl">
              <div className="border-b border-white/[0.06] px-4 py-3 text-[11px] font-semibold uppercase tracking-[0.14em] text-slate-500">
                Recent security events
              </div>
              <ul className="max-h-80 divide-y divide-white/[0.04] overflow-y-auto">
                {recent.length === 0 ? (
                  <li className="px-4 py-6 text-center text-[12px] text-slate-500">
                    No events yet. Create a session to start the audit trail.
                  </li>
                ) : (
                  recent.slice(0, 6).map((event) => (
                    <li key={event.id} className="px-4 py-3">
                      <div className="flex items-center gap-2">
                        <span
                          className={`size-1.5 rounded-full ${
                            event.severity === "critical"
                              ? "bg-rose-400"
                              : event.severity === "warning"
                                ? "bg-amber-400"
                                : event.severity === "notice"
                                  ? "bg-brand-400"
                                  : "bg-slate-500"
                          }`}
                        />
                        <p className="text-[12px] text-slate-200">{event.summary}</p>
                      </div>
                      <p className="mt-0.5 pl-3.5 text-[10px] text-slate-600">
                        {event.actor_label} · {new Date(event.created_at).toLocaleTimeString()}
                      </p>
                    </li>
                  ))
                )}
              </ul>
            </div>
          ) : null}
        </div>

        <div className="relative">
          <button
            type="button"
            onClick={() => setMenu(menu === "user" ? null : "user")}
            className="flex items-center gap-2 rounded-xl border border-white/[0.07] py-1 pl-1 pr-2 transition hover:bg-white/[0.05]"
          >
            <span className="flex size-7 items-center justify-center rounded-lg bg-gradient-to-br from-brand-400/30 to-brand-600/20 text-[11px] font-semibold text-brand-100">
              {initials(user.name)}
            </span>
            <span className="hidden text-left sm:block">
              <span className="block text-[12px] font-medium leading-tight text-slate-200">
                {user.name}
              </span>
            </span>
            <ChevronDown className="size-3.5 text-slate-500" />
          </button>
          {menu === "user" ? (
            <div className="absolute right-0 top-11 w-64 overflow-hidden rounded-2xl border border-white/[0.08] bg-ink-900 shadow-2xl">
              <div className="border-b border-white/[0.06] px-4 py-3">
                <p className="text-[13px] font-medium text-white">{user.name}</p>
                <p className="truncate text-[11px] text-slate-500">{user.email}</p>
              </div>
              <button
                type="button"
                disabled={pending}
                onClick={() => startTransition(() => { void signOut().then(() => router.refresh()); })}
                className="flex w-full items-center gap-2 px-4 py-3 text-left text-[12px] text-slate-300 transition hover:bg-white/[0.05]"
              >
                <LogOut className="size-3.5" /> {pending ? "Signing out…" : "Sign out"}
              </button>
            </div>
          ) : null}
        </div>
      </div>
    </header>
  );
}
