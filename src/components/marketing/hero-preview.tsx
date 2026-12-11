import { Badge } from "@/components/ui/badge";
import { Check, CircleStop, MonitorPlay, ShieldCheck } from "lucide-react";

/** Static, illustrative screenshot of the support console. No live data. */
export function HeroPreview() {
  return (
    <div className="relative w-full max-w-[560px]">
      <div className="absolute -inset-3 rounded-[26px] bg-gradient-to-br from-brand-400/20 via-transparent to-transparent blur-2xl" />
      <div className="relative overflow-hidden rounded-2xl border border-white/[0.09] bg-ink-900/90 shadow-2xl">
        <div className="flex items-center justify-between border-b border-white/[0.06] px-4 py-2.5">
          <div className="flex items-center gap-1.5">
            <span className="size-2 rounded-full bg-rose-400/70" />
            <span className="size-2 rounded-full bg-amber-400/70" />
            <span className="size-2 rounded-full bg-emerald-400/70" />
          </div>
          <span className="font-mono text-[10px] tracking-wider text-slate-500">K7P2-9QXM</span>
          <Badge tone="success" dot>
            active
          </Badge>
        </div>

        <div className="p-3.5">
          <div className="relative aspect-[16/10] overflow-hidden rounded-lg border border-white/[0.07] bg-gradient-to-br from-ink-800 to-ink-950">
            <div className="absolute inset-0 grid-noise opacity-40" />
            {/* Mock phone screen */}
            <div className="absolute inset-y-3 left-1/2 w-[118px] -translate-x-1/2 overflow-hidden rounded-[14px] border border-white/15 bg-ink-850 shadow-lg">
              <div className="mx-auto mt-1.5 h-1 w-8 rounded-full bg-white/20" />
              <div className="space-y-1.5 p-2">
                <div className="h-1.5 w-12 rounded bg-white/25" />
                <div className="grid grid-cols-3 gap-1 pt-1">
                  {Array.from({ length: 6 }).map((_, i) => (
                    <div key={i} className="aspect-square rounded-[3px] bg-white/[0.08]" />
                  ))}
                </div>
                <div className="mt-1 h-1 w-full rounded bg-white/[0.12]" />
                <div className="h-1 w-2/3 rounded bg-white/[0.12]" />
              </div>
            </div>

            {/* Cursor demonstrating pointer */}
            <div className="absolute bottom-[28%] right-[32%]">
              <svg viewBox="0 0 12 18" className="size-4 text-brand-300 drop-shadow-[0_0_6px_rgba(34,211,238,0.8)]">
                <path d="M1 1l9 8-4 0.6 2.2 4.9-2 0.9-2.2-4.9L1 13z" fill="currentColor" stroke="#050b16" strokeWidth="0.7" />
              </svg>
            </div>

            <div className="absolute left-2 top-2 rounded-md bg-rose-500/90 px-1.5 py-0.5 text-[8px] font-bold uppercase tracking-wider text-white">
              ● live
            </div>
            <div className="absolute bottom-2 right-2 w-[70px] overflow-hidden rounded border border-white/20">
              <div className="aspect-video bg-gradient-to-br from-slate-600/40 to-slate-800/60" />
              <div className="bg-ink-950 px-1 py-0.5 text-[6px] text-slate-500">your screen</div>
            </div>
          </div>

          <div className="mt-3 space-y-1.5">
            {[
              { label: "Screen viewing", state: "granted" },
              { label: "Input assistance", state: "pending" },
              { label: "File transfer", state: "granted" },
            ].map((row) => (
              <div
                key={row.label}
                className="flex items-center gap-2 rounded-md border border-white/[0.06] bg-white/[0.02] px-2.5 py-1.5"
              >
                <span className="text-[10px] text-slate-300">{row.label}</span>
                <span className="ml-auto">
                  {row.state === "granted" ? (
                    <Badge tone="success" className="px-1.5 py-0 text-[8px]">
                      <Check className="size-2" /> approved
                    </Badge>
                  ) : (
                    <Badge tone="warning" className="px-1.5 py-0 text-[8px]">
                      awaiting
                    </Badge>
                  )}
                </span>
              </div>
            ))}
          </div>

          <div className="mt-3 flex items-center gap-2">
            <div className="inline-flex items-center gap-1 rounded-md border border-rose-400/25 bg-rose-400/10 px-2 py-1 text-[9px] font-medium text-rose-200">
              <CircleStop className="size-2.5" /> disconnect
            </div>
            <div className="inline-flex items-center gap-1 rounded-md border border-white/[0.08] px-2 py-1 text-[9px] text-slate-400">
              <ShieldCheck className="size-2.5 text-brand-400" /> hash chain verified
            </div>
            <span className="ml-auto inline-flex items-center gap-1 text-[9px] text-slate-600">
              <MonitorPlay className="size-2.5" /> p2p · dtls-srtp
            </span>
          </div>
        </div>
      </div>
      <p className="mt-2 text-center text-[9.5px] uppercase tracking-[0.16em] text-slate-600">
        Illustrative console preview
      </p>
    </div>
  );
}
