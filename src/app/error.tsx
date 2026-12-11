"use client";

import { useEffect } from "react";
import { RotateCcw, ShieldAlert } from "lucide-react";
import { Button, LinkButton } from "@/components/ui/button";

export default function GlobalError({
  error,
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  useEffect(() => {
    // Errors are surfaced here but never log message contents that could
    // contain screen or file data.
    console.error("AssistLink route error", error.digest ?? "");
  }, [error]);

  return (
    <div className="flex min-h-svh items-center justify-center px-4">
      <div className="w-full max-w-md rounded-2xl border border-white/10 bg-ink-900/80 p-6 text-center">
        <div className="mx-auto mb-4 flex size-11 items-center justify-center rounded-xl border border-rose-400/25 bg-rose-400/10 text-rose-300">
          <ShieldAlert className="size-5" />
        </div>
        <h1 className="text-base font-semibold text-white">Something went wrong</h1>
        <p className="mt-1.5 text-[12.5px] leading-relaxed text-slate-400">
          The page could not finish loading. No session data has been shared as a result. You can
          retry, or return to the dashboard.
        </p>
        {error.digest ? (
          <p className="mt-2 font-mono text-[10px] text-slate-600">ref {error.digest}</p>
        ) : null}
        <div className="mt-5 flex justify-center gap-2">
          <Button onClick={reset} icon={<RotateCcw className="size-3.5" />} size="sm">
            Try again
          </Button>
          <LinkButton href="/dashboard" variant="secondary" size="sm">
            Dashboard
          </LinkButton>
        </div>
      </div>
    </div>
  );
}
