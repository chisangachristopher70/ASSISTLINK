import { Suspense } from "react";
import { Smartphone } from "lucide-react";
import { requireAuth } from "@/server/auth";
import * as data from "@/server/data";
import { Topbar } from "@/components/app-shell/topbar";
import { Card, CardHeader, EmptyState } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { PairingPanel } from "@/components/devices/pairing-panel";
import { DeviceRow } from "@/components/devices/device-row";
import { backendKind } from "@/server/store";

export const metadata = { title: "Devices" };

export default function DevicesPage() {
  return (
    <Suspense fallback={<div className="min-h-svh" />}>
      <DevicesContent />
    </Suspense>
  );
}

async function DevicesContent() {
  const auth = await requireAuth();
  if (!auth) return null;
  const [devices, { events }] = await Promise.all([data.listDevices(auth), data.listEvents(auth)]);
  const demo = backendKind() === "memory";

  return (
    <>
      <Topbar
        title="Devices"
        subtitle="Enrolled Android companions and their capabilities"
        user={auth.user}
        recent={events}
      />
      <main className="mx-auto grid w-full max-w-7xl flex-1 gap-6 px-4 py-6 sm:px-6 lg:grid-cols-[1fr_400px]">
        <div className="space-y-6">
          <Card>
            <CardHeader
              title={`${devices.length} device record${devices.length === 1 ? "" : "s"}`}
              description={
                demo
                  ? "Demo records illustrate the enrolment model — they do not represent a paired phone."
                  : "Pair the companion app using the enrolment code shown on the device."
              }
              action={<Badge tone="brand">companion app</Badge>}
            />
            {devices.length === 0 ? (
              <EmptyState
                icon={<Smartphone className="size-5" />}
                title="No devices yet"
                description="Add a record to track which phones the companion app is installed on, and which capabilities are available."
              />
            ) : (
              <ul className="divide-y divide-white/[0.04]">
                {devices.map((device) => (
                  <DeviceRow key={device.id} device={device} />
                ))}
              </ul>
            )}
          </Card>

          <Card className="bg-ink-900/40">
            <CardHeader
              title="What enrolment does and does not do"
            />
            <div className="grid gap-3 p-5 sm:grid-cols-2">
              <div className="rounded-xl border border-emerald-400/20 bg-emerald-400/[0.04] p-4">
                <p className="text-[12px] font-medium text-emerald-200">Enrolment</p>
                <ul className="mt-1.5 space-y-1 text-[11.5px] leading-relaxed text-emerald-100/70">
                  <li>• Links a physical phone to your account</li>
                  <li>• Records Android and app versions</li>
                  <li>• Reports which capabilities are enabled</li>
                  <li>• Lets sessions target that device</li>
                </ul>
              </div>
              <div className="rounded-xl border border-rose-400/20 bg-rose-400/[0.04] p-4">
                <p className="text-[12px] font-medium text-rose-200">It does not</p>
                <ul className="mt-1.5 space-y-1 text-[11.5px] leading-relaxed text-rose-100/70">
                  <li>• Grant screen capture permission</li>
                  <li>• Enable the accessibility service</li>
                  <li>• Allow control while the device is locked</li>
                  <li>• Survive uninstall or permission revocation</li>
                </ul>
              </div>
            </div>
          </Card>
        </div>

        <div className="space-y-6">
          <Card>
            <CardHeader
              title="Pair the companion app"
              description="Creates the record and issues a one-time device token"
            />
            <PairingPanel />
          </Card>
          <Card className="p-5">
            <h4 className="text-[13px] font-semibold text-white">Android build targets</h4>
            <ul className="mt-3 space-y-2 text-[11.5px] leading-relaxed text-slate-500">
              <li>
                <span className="font-mono text-slate-400">minSdk 26</span> — Android 8.0 baseline for
                foreground service types
              </li>
              <li>
                <span className="font-mono text-slate-400">targetSdk 34</span> — Android 14 behaviour,
                required FGS types
              </li>
              <li>
                <span className="font-mono text-slate-400">compileSdk 35</span>
              </li>
            </ul>
            <p className="mt-3 text-[11px] leading-relaxed text-slate-600">
              The Kotlin project lives in <span className="font-mono">android/</span> in this
              repository and builds with Gradle 8 + AGP 8.
            </p>
          </Card>
        </div>
      </main>
    </>
  );
}
