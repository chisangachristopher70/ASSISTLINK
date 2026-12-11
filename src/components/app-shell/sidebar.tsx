"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import {
  Activity,
  FileClock,
  LayoutDashboard,
  LifeBuoy,
  MonitorSmartphone,
  Radio,
  Smartphone,
} from "lucide-react";
import { cn } from "@/lib/utils";
import { Logo } from "@/components/brand";

const nav = [
  { href: "/dashboard", label: "Overview", icon: LayoutDashboard },
  { href: "/sessions", label: "Sessions", icon: Radio },
  { href: "/devices", label: "Devices", icon: Smartphone },
  { href: "/audit", label: "Security log", icon: FileClock },
  { href: "/console", label: "Support console", icon: MonitorSmartphone },
];

export function Sidebar({ demo }: { demo: boolean }) {
  const pathname = usePathname();
  return (
    <aside className="sticky top-0 hidden h-svh w-[248px] shrink-0 flex-col border-r border-white/[0.06] bg-ink-900/60 px-4 py-5 lg:flex">
      <div className="px-1">
        <Logo href="/dashboard" />
      </div>

      <nav className="mt-8 flex-1 space-y-1">
        <p className="px-3 pb-2 text-[10px] font-semibold uppercase tracking-[0.18em] text-slate-600">
          Workspace
        </p>
        {nav.map(({ href, label, icon: Icon }) => {
          const active = pathname === href || pathname.startsWith(`${href}/`);
          return (
            <Link
              key={href}
              href={href}
              className={cn(
                "group flex items-center gap-3 rounded-xl px-3 py-2 text-[13px] font-medium transition",
                active
                  ? "bg-brand-400/10 text-brand-100 shadow-[inset_0_0_0_1px_rgba(34,211,238,0.18)]"
                  : "text-slate-400 hover:bg-white/[0.04] hover:text-slate-200",
              )}
            >
              <Icon
                className={cn(
                  "size-[17px] transition",
                  active ? "text-brand-300" : "text-slate-500 group-hover:text-slate-300",
                )}
              />
              {label}
            </Link>
          );
        })}
      </nav>

      <div className="space-y-3">
        <Link
          href="/how-it-works"
          className="flex items-start gap-2.5 rounded-xl border border-white/[0.06] bg-white/[0.02] px-3 py-3 transition hover:border-white/[0.12]"
        >
          <LifeBuoy className="mt-0.5 size-4 shrink-0 text-slate-500" />
          <span>
            <span className="block text-[12px] font-medium text-slate-300">How it works</span>
            <span className="block text-[11px] leading-relaxed text-slate-500">
              What Android allows
            </span>
          </span>
        </Link>
        <div className="flex items-center gap-2 px-3 text-[11px] text-slate-600">
          <Activity className="size-3" />
          <span>{demo ? "Demo backend" : "Supabase backend"}</span>
          <span className="ml-auto rounded-full border border-white/[0.08] px-1.5 py-px text-[10px] text-slate-500">
            v1.0
          </span>
        </div>
      </div>
    </aside>
  );
}

export function MobileNav() {
  const pathname = usePathname();
  return (
    <nav className="fixed inset-x-0 bottom-0 z-40 flex border-t border-white/[0.08] bg-ink-900/95 backdrop-blur lg:hidden">
      {nav.slice(0, 4).map(({ href, label, icon: Icon }) => {
        const active = pathname === href || pathname.startsWith(`${href}/`);
        return (
          <Link
            key={href}
            href={href}
            className={cn(
              "flex flex-1 flex-col items-center gap-1 py-2.5 text-[10px] font-medium",
              active ? "text-brand-300" : "text-slate-500",
            )}
          >
            <Icon className="size-[18px]" />
            {label}
          </Link>
        );
      })}
    </nav>
  );
}
