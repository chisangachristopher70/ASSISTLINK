import { AlertTriangle, Code2, Download, KeyRound, Settings2, Smartphone, Terminal } from "lucide-react";
import { MarketingShell } from "@/components/marketing/site-shell";
import { Badge } from "@/components/ui/badge";

export const metadata = { title: "Android companion" };

const steps = [
  {
    icon: Download,
    title: "Build or install the companion",
    body: "The Kotlin project ships in this repository (/android). Build with Gradle 8 + AGP 8, or install the signed APK your organisation distributes.",
    code: "./gradlew :app:assembleDebug\nadb install -r app/build/outputs/apk/debug/app-debug.apk",
  },
  {
    icon: KeyRound,
    title: "Pair the device",
    body: "In the web console open Devices → Pair the companion app. Copy the one-time token into the app. It is stored in EncryptedSharedPreferences (Keystore-backed).",
    code: "Settings → Devices → Pair → copy token",
  },
  {
    icon: Settings2,
    title: "Enable input assistance (optional)",
    body: "Only if a session needs input. The app opens Android Settings → Accessibility; the owner flips the switch. AssistLink cannot do this for them.",
    code: "Settings → Accessibility → AssistLink input assistance",
  },
  {
    icon: Smartphone,
    title: "Join with a session code",
    body: "When the agent gives a code, the owner types it in the companion. Android shows its MediaProjection dialog when capture starts and a permanent notification while it runs.",
    code: "XXXX-XXXX → Join → Allow screen share",
  },
];

const files = [
  "android/app/src/main/AndroidManifest.xml",
  "android/app/src/main/java/app/assistlink/companion/capture/ScreenCaptureService.kt",
  "android/app/src/main/java/app/assistlink/companion/capture/ScreenVideoCapturer.kt",
  "android/app/src/main/java/app/assistlink/companion/input/AssistAccessibilityService.kt",
  "android/app/src/main/res/xml/accessibility_service_config.xml",
];

export default function AndroidPage() {
  return (
    <MarketingShell
      eyebrow="Android companion"
      title="The native half of AssistLink"
      description="Screen capture, gesture delivery and file transfer on Android all require an installed app the owner controls. This page is the build and consent reference."
    >
      <div className="space-y-10">
        <div className="rounded-2xl border border-amber-400/25 bg-amber-400/[0.06] p-5">
          <p className="flex items-center gap-2 text-[13px] font-semibold text-amber-200">
            <AlertTriangle className="size-4" /> What the companion cannot do
          </p>
          <ul className="mt-2 grid gap-1.5 text-[12px] leading-relaxed text-amber-100/75 sm:grid-cols-2">
            <li>• Auto-accept Android&apos;s MediaProjection dialog</li>
            <li>• Enable its own AccessibilityService</li>
            <li>• Capture FLAG_SECURE apps or a locked screen</li>
            <li>• Run without a visible foreground notification</li>
            <li>• Survive permission revocation or uninstall</li>
            <li>• Inject input without the owner&apos;s per-session approval</li>
          </ul>
        </div>

        <section>
          <h2 className="text-[15px] font-semibold text-white">Setup flow</h2>
          <ol className="mt-4 space-y-3">
            {steps.map(({ icon: Icon, title, body, code }, index) => (
              <li
                key={title}
                className="rounded-2xl border border-white/[0.07] bg-ink-900/60 p-5"
              >
                <div className="flex items-start gap-3">
                  <span className="mt-0.5 flex size-8 shrink-0 items-center justify-center rounded-lg border border-brand-400/20 bg-brand-400/10 text-brand-300">
                    <Icon className="size-4" />
                  </span>
                  <div className="min-w-0">
                    <p className="text-[13px] font-semibold text-white">
                      <span className="mr-2 font-mono text-[11px] text-slate-600">
                        0{index + 1}
                      </span>
                      {title}
                    </p>
                    <p className="mt-1 text-[12px] leading-relaxed text-slate-400">{body}</p>
                    <pre className="mt-2 overflow-x-auto rounded-lg bg-ink-950/80 px-3 py-2 font-mono text-[10.5px] leading-relaxed text-slate-400">
                      {code}
                    </pre>
                  </div>
                </div>
              </li>
            ))}
          </ol>
        </section>

        <section>
          <h2 className="flex items-center gap-2 text-[15px] font-semibold text-white">
            <Code2 className="size-4 text-brand-300" /> Key source files
          </h2>
          <ul className="mt-3 space-y-1.5">
            {files.map((file) => (
              <li
                key={file}
                className="rounded-lg border border-white/[0.06] bg-ink-950/60 px-3 py-2 font-mono text-[11px] text-slate-400"
              >
                {file}
              </li>
            ))}
          </ul>
        </section>

        <section>
          <h2 className="text-[15px] font-semibold text-white">Consent gates in code</h2>
          <div className="mt-3 grid gap-3 md:grid-cols-2">
            <div className="rounded-xl border border-white/[0.07] bg-ink-900/60 p-4">
              <Badge tone="brand" className="mb-2">MediaProjection</Badge>
              <p className="text-[11.5px] leading-relaxed text-slate-400">
                <code className="text-brand-300">createScreenCaptureIntent()</code> is invoked on
                every share. A registered{" "}
                <code className="text-brand-300">MediaProjection.Callback</code> tears capture down
                the moment Android reports revocation. The foreground notification cannot be
                dismissed while capture runs.
              </p>
            </div>
            <div className="rounded-xl border border-white/[0.07] bg-ink-900/60 p-4">
              <Badge tone="warning" className="mb-2">AccessibilityService</Badge>
              <p className="text-[11.5px] leading-relaxed text-slate-400">
                The manifest requests only{" "}
                <code className="text-brand-300">canPerformGestures</code> and{" "}
                <code className="text-brand-300">canRetrieveWindowContent</code>. No key filtering,
                no text reading. <code className="text-brand-300">dispatch()</code> refuses when
                consent is missing, the keyguard is up, or the session is paused.
              </p>
            </div>
          </div>
        </section>

        <section className="rounded-2xl border border-white/[0.07] bg-ink-900/40 p-5">
          <h2 className="flex items-center gap-2 text-[13px] font-semibold text-white">
            <Terminal className="size-4" /> Continuous integration
          </h2>
          <p className="mt-2 text-[12px] leading-relaxed text-slate-400">
            GitHub Actions compiles the companion, runs its unit tests and assembles an
            installable APK on every change. The{" "}
            <code className="text-brand-300">Android APK</code> workflow builds one on demand for
            your own server URL. The web deployment you are reading this on has no Android SDK, so
            it cannot build the app itself.
          </p>
          <p className="mt-2 text-[12px] leading-relaxed text-slate-400">
            The APK is <strong className="text-slate-200">debug-signed</strong> — fine for
            installing on a test device, not for distribution. Re-sign with your own keystore
            before shipping. Compilation and unit tests passing is not the same as having run the
            app on a phone: MediaProjection capture and AccessibilityService dispatch still need
            verification on real hardware.
          </p>
        </section>
      </div>
    </MarketingShell>
  );
}
