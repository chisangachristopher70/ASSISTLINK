import { AlertTriangle, Ban, CheckCircle2, Info, Smartphone } from "lucide-react";
import { MarketingShell } from "@/components/marketing/site-shell";
import { Badge } from "@/components/ui/badge";
import { ANDROID_LIMITATIONS, MILESTONES } from "@/lib/platform";

export const metadata = { title: "How it works" };

const matrix = [
  { os: "Android 5–6 (API 21–23)", capture: "Yes", input: "Limited", notes: "MediaProjection basic; older gesture APIs" },
  { os: "Android 7–8 (API 24–27)", capture: "Yes", input: "Yes", notes: "Multi-window caution; secure surfaces blocked" },
  { os: "Android 9 (API 28)", capture: "Yes", input: "Yes", notes: "GestureDescription available" },
  { os: "Android 10–11 (API 29–30)", capture: "Yes", input: "Yes", notes: "Per-capture notification required; secure flags enforced" },
  { os: "Android 12–13 (API 31–33)", capture: "Yes", input: "Yes", notes: "Approximate coordinates in some accessibility events" },
  { os: "Android 14–15 (API 34–35)", capture: "Yes", input: "Yes", notes: "Foreground service types enforced; user-visible indicators" },
];

export default function HowItWorksPage() {
  return (
    <MarketingShell
      eyebrow="Platform reference"
      title="What Android actually allows"
      description="AssistLink is built on officially supported Android APIs only. This page documents the mechanisms, the limitations they impose, and which capabilities require the native companion app."
    >
      <div className="space-y-12">
        <section>
          <h2 className="text-lg font-semibold text-white">1. Screen viewing pipeline</h2>
          <div className="mt-4 grid gap-4 md:grid-cols-2">
            <div className="rounded-2xl border border-white/[0.07] bg-ink-900/60 p-5">
              <Badge tone="brand" className="mb-3">
                <Smartphone className="size-3" /> Native Android
              </Badge>
              <ol className="space-y-2 text-[12.5px] leading-relaxed text-slate-400">
                <li>
                  <span className="text-slate-200">1.</span> The companion app starts a
                  foreground service of type <code className="text-[11px] text-brand-300">mediaProjection</code>.
                </li>
                <li>
                  <span className="text-slate-200">2.</span> <code className="text-[11px] text-brand-300">MediaProjectionManager.createScreenCaptureIntent()</code>{" "}
                  launches Android&apos;s own consent dialog — every time.
                </li>
                <li>
                  <span className="text-slate-200">3.</span> Frames arrive via{" "}
                  <code className="text-[11px] text-brand-300">ImageReader</code>, encoded with
                  MediaCodec and sent to a WebRTC video track.
                </li>
                <li>
                  <span className="text-slate-200">4.</span> A permanent notification provides a
                  stop action; revoking it tears the pipeline down.
                </li>
              </ol>
            </div>
            <div className="rounded-2xl border border-white/[0.07] bg-ink-900/60 p-5">
              <Badge tone="neutral" className="mb-3">
                Browser demonstration
              </Badge>
              <ol className="space-y-2 text-[12.5px] leading-relaxed text-slate-400">
                <li>
                  <span className="text-slate-200">1.</span> The owner confirms a consent dialog
                  inside AssistLink.
                </li>
                <li>
                  <span className="text-slate-200">2.</span> The browser&apos;s{" "}
                  <code className="text-[11px] text-brand-300">getDisplayMedia()</code> picker
                  chooses a tab, window or screen.
                </li>
                <li>
                  <span className="text-slate-200">3.</span> The track is attached to a peer
                  connection and negotiated over signalling.
                </li>
                <li>
                  <span className="text-slate-200">4.</span> The browser&apos;s own &ldquo;Stop
                  sharing&rdquo; toolbar and AssistLink&apos;s button both end the stream.
                </li>
              </ol>
            </div>
          </div>
        </section>

        <section>
          <h2 className="text-lg font-semibold text-white">2. Input assistance mechanism</h2>
          <p className="mt-2 max-w-3xl text-[13px] leading-relaxed text-slate-400">
            Input events are normalised coordinates delivered to the companion app, which converts
            them into an Android{" "}
            <code className="text-[11.5px] text-brand-300">GestureDescription</code> and dispatches
            through its own AccessibilityService. The server authorises the action (agent role,
            active session, granted consent) before the device applies it. The server holds no
            code path that can inject input directly.
          </p>
          <div className="mt-4 grid gap-3 sm:grid-cols-3">
            {[
              { title: "Owner enables service", detail: "Android Settings → Accessibility. AssistLink explains why, then hands off." },
              { title: "Owner approves per session", detail: "Consent for remote_input is separate from screen_view." },
              { title: "Every action is gated", detail: "Paused sessions and revoked consent stop delivery immediately." },
            ].map((card) => (
              <div key={card.title} className="rounded-xl border border-white/[0.07] bg-ink-900/60 p-4">
                <p className="text-[12.5px] font-medium text-slate-200">{card.title}</p>
                <p className="mt-1 text-[11.5px] leading-relaxed text-slate-500">{card.detail}</p>
              </div>
            ))}
          </div>
        </section>

        <section>
          <h2 className="text-lg font-semibold text-white">3. Documented limitations</h2>
          <div className="mt-4 space-y-2.5">
            {ANDROID_LIMITATIONS.map((limit) => {
              const Icon =
                limit.severity === "blocker"
                  ? Ban
                  : limit.severity === "limitation"
                    ? AlertTriangle
                    : Info;
              return (
                <div
                  key={limit.id}
                  className="flex items-start gap-3 rounded-xl border border-white/[0.07] bg-ink-900/50 p-4"
                >
                  <Icon
                    className={`mt-0.5 size-4 shrink-0 ${
                      limit.severity === "blocker"
                        ? "text-rose-400"
                        : limit.severity === "limitation"
                          ? "text-amber-400"
                          : "text-brand-400"
                    }`}
                  />
                  <div>
                    <div className="flex flex-wrap items-center gap-2">
                      <p className="text-[13px] font-medium text-slate-200">{limit.title}</p>
                      <Badge
                        tone={
                          limit.severity === "blocker"
                            ? "danger"
                            : limit.severity === "limitation"
                              ? "warning"
                              : "brand"
                        }
                      >
                        {limit.severity}
                      </Badge>
                    </div>
                    <p className="mt-1 text-[12px] leading-relaxed text-slate-500">{limit.detail}</p>
                  </div>
                </div>
              );
            })}
          </div>
        </section>

        <section>
          <h2 className="text-lg font-semibold text-white">4. Device support matrix</h2>
          <div className="mt-4 overflow-x-auto rounded-2xl border border-white/[0.07]">
            <table className="w-full min-w-[640px] text-left text-[12px]">
              <thead className="bg-white/[0.03] text-[10px] uppercase tracking-wider text-slate-500">
                <tr>
                  <th className="px-4 py-3 font-medium">Android release</th>
                  <th className="px-4 py-3 font-medium">Screen capture</th>
                  <th className="px-4 py-3 font-medium">Input assistance</th>
                  <th className="px-4 py-3 font-medium">Notes</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-white/[0.05]">
                {matrix.map((row) => (
                  <tr key={row.os}>
                    <td className="px-4 py-3 text-slate-300">{row.os}</td>
                    <td className="px-4 py-3">
                      <span className="inline-flex items-center gap-1 text-emerald-300">
                        <CheckCircle2 className="size-3" /> {row.capture}
                      </span>
                    </td>
                    <td className="px-4 py-3">
                      <span className="inline-flex items-center gap-1 text-emerald-300">
                        <CheckCircle2 className="size-3" /> {row.input}
                      </span>
                    </td>
                    <td className="px-4 py-3 text-slate-500">{row.notes}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <p className="mt-3 text-[11px] leading-relaxed text-slate-600">
            &ldquo;Yes&rdquo; means the API is available and the path is implemented in the companion
            app. Manufacturer customisations (MIUI, One UI, OxygenOS) can restrict background
            services further; the companion app surfaces those restrictions instead of fighting them.
          </p>
        </section>

        <section>
          <h2 className="text-lg font-semibold text-white">5. Milestone status</h2>
          <div className="mt-4 space-y-3">
            {MILESTONES.map((m) => (
              <div key={m.key} className="rounded-2xl border border-white/[0.07] bg-ink-900/50 p-5">
                <div className="flex flex-wrap items-center gap-2">
                  <h3 className="text-[13.5px] font-semibold text-white">{m.title}</h3>
                  <Badge
                    tone={
                      m.status === "delivered" ? "success" : m.status === "in_progress" ? "brand" : "muted"
                    }
                  >
                    {m.status.replace("_", " ")}
                  </Badge>
                </div>
                <p className="mt-1 text-[12px] leading-relaxed text-slate-500">{m.summary}</p>
                <ul className="mt-3 grid gap-1.5 sm:grid-cols-2">
                  {m.items.map((item) => (
                    <li key={item.label} className="flex items-start gap-2 text-[11.5px]">
                      <span
                        className={`mt-1 size-1.5 shrink-0 rounded-full ${
                          item.state === "done"
                            ? "bg-emerald-400"
                            : item.state === "partial"
                              ? "bg-amber-400"
                              : "bg-slate-600"
                        }`}
                      />
                      <span className={item.state === "planned" ? "text-slate-600" : "text-slate-400"}>
                        {item.label}
                      </span>
                    </li>
                  ))}
                </ul>
              </div>
            ))}
          </div>
        </section>
      </div>
    </MarketingShell>
  );
}
