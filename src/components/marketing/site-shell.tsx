import Link from "next/link";
import { ArrowLeft } from "lucide-react";
import { Logo } from "@/components/brand";

export function MarketingShell({
  children,
  eyebrow,
  title,
  description,
}: {
  children: React.ReactNode;
  eyebrow: string;
  title: string;
  description: string;
}) {
  return (
    <div className="relative min-h-svh">
      <div className="pointer-events-none absolute inset-0 grid-noise opacity-40 [mask-image:radial-gradient(ellipse_at_top,black,transparent_65%)]" />
      <header className="relative border-b border-white/[0.06]">
        <div className="mx-auto flex h-16 max-w-5xl items-center justify-between px-4 sm:px-6">
          <Logo />
          <Link
            href="/"
            className="inline-flex items-center gap-1.5 text-[12px] text-slate-500 transition hover:text-slate-200"
          >
            <ArrowLeft className="size-3.5" /> Back to site
          </Link>
        </div>
      </header>
      <main className="relative mx-auto max-w-5xl px-4 pb-20 pt-12 sm:px-6">
        <p className="text-[11px] font-semibold uppercase tracking-[0.18em] text-brand-400">
          {eyebrow}
        </p>
        <h1 className="mt-3 text-balance-tight text-3xl font-semibold tracking-tight text-white sm:text-4xl">
          {title}
        </h1>
        <p className="mt-3 max-w-2xl text-[14px] leading-relaxed text-slate-400">{description}</p>
        <div className="mt-10">{children}</div>
      </main>
    </div>
  );
}
