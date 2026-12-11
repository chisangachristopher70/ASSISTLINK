import Link from "next/link";
import { Compass } from "lucide-react";
import { Logo } from "@/components/brand";
import { LinkButton } from "@/components/ui/button";

export default function NotFound() {
  return (
    <div className="relative flex min-h-svh flex-col items-center justify-center px-4">
      <div className="pointer-events-none absolute inset-0 grid-noise opacity-40 [mask-image:radial-gradient(ellipse_at_center,black,transparent_70%)]" />
      <div className="relative z-10 flex flex-col items-center text-center">
        <Logo href="/" />
        <div className="mt-10 rounded-2xl border border-white/10 bg-white/[0.03] p-3 text-slate-400">
          <Compass className="size-6" />
        </div>
        <h1 className="mt-5 text-2xl font-semibold tracking-tight text-white">
          That page isn&apos;t here
        </h1>
        <p className="mt-2 max-w-sm text-[13px] leading-relaxed text-slate-500">
          The page may have moved, or the session link has expired. Session rooms are only
          reachable while you are a participant.
        </p>
        <div className="mt-6 flex flex-wrap justify-center gap-2">
          <LinkButton href="/dashboard" size="md">
            Go to dashboard
          </LinkButton>
          <LinkButton href="/" variant="secondary" size="md">
            Back to site
          </LinkButton>
        </div>
        <p className="mt-8 text-[11px] text-slate-600">
          Need a hand?{" "}
          <Link href="/how-it-works" className="text-brand-300 hover:text-brand-200">
            Read how sessions work
          </Link>
        </p>
      </div>
    </div>
  );
}
