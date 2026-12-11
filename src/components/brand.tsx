import Link from "next/link";
import { cn } from "@/lib/utils";

export function LogoMark({ className }: { className?: string }) {
  return (
    <span
      className={cn(
        "relative inline-flex size-9 items-center justify-center rounded-xl border border-brand-300/30 bg-gradient-to-b from-brand-400/25 to-brand-600/10 text-brand-200 shadow-[0_0_24px_-8px_rgba(34,211,238,0.7)]",
        className,
      )}
      aria-hidden
    >
      <svg viewBox="0 0 24 24" fill="none" className="size-5">
        <rect x="2.5" y="4.5" width="12" height="10" rx="2" stroke="currentColor" strokeWidth="1.6" />
        <rect x="8.5" y="9.5" width="13" height="10" rx="2" fill="currentColor" fillOpacity="0.16" stroke="currentColor" strokeWidth="1.6" />
        <path d="M16 4.5h4.5" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" />
        <circle cx="20.75" cy="4.5" r="1.25" fill="currentColor" />
      </svg>
    </span>
  );
}

export function Logo({ href = "/", compact = false }: { href?: string; compact?: boolean }) {
  return (
    <Link href={href} className="group inline-flex items-center gap-2.5">
      <LogoMark />
      {!compact && (
        <span className="flex flex-col leading-none">
          <span className="text-[15px] font-semibold tracking-tight text-white">
            Assist<span className="text-brand-300">Link</span>
          </span>
          <span className="mt-1 text-[10px] font-medium uppercase tracking-[0.18em] text-slate-500">
            Consent-first remote support
          </span>
        </span>
      )}
    </Link>
  );
}
