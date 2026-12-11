"use client";

import { useNowBucket } from "@/lib/use-now";

import { useTransition } from "react";
import { Accessibility, MonitorSmartphone, Trash2, Upload } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { relativeTime } from "@/lib/utils";
import type { DeviceRecord } from "@/lib/domain";
import { removeDeviceAction } from "@/app/actions/sessions";

export function DeviceRow({ device }: { device: DeviceRecord }) {
  const now = useNowBucket();
  const [pending, startTransition] = useTransition();

  const caps = [
    { key: "screen_capture", label: "Capture", on: device.capabilities.screen_capture, icon: MonitorSmartphone },
    { key: "accessibility_control", label: "Input", on: device.capabilities.accessibility_control, icon: Accessibility },
    { key: "file_transfer", label: "Files", on: device.capabilities.file_transfer, icon: Upload },
  ] as const;

  return (
    <li className="flex flex-wrap items-center gap-3 px-5 py-4">
      <span className="flex size-10 items-center justify-center rounded-xl border border-white/[0.08] bg-white/[0.02] text-slate-400">
        <MonitorSmartphone className="size-4.5" />
      </span>
      <div className="min-w-0 flex-1">
        <div className="flex flex-wrap items-center gap-2">
          <p className="text-[13px] font-medium text-white">{device.name}</p>
          <Badge tone={device.companion_installed ? "success" : "warning"}>
            {device.companion_installed ? "paired" : "record only"}
          </Badge>
        </div>
        <p className="text-[11px] text-slate-500">
          {device.model} · Android {device.android_version} · app {device.app_version} · added{" "}
          {relativeTime(device.enrolled_at, now)}
        </p>
      </div>
      <div className="flex items-center gap-1.5">
        {caps.map(({ key, label, on, icon: Icon }) => (
          <span
            key={key}
            title={`${label}: ${on ? "enabled" : "not enabled"}`}
            className={`inline-flex items-center gap-1 rounded-md border px-1.5 py-1 text-[9.5px] font-medium ${
              on
                ? "border-emerald-400/25 bg-emerald-400/10 text-emerald-300"
                : "border-white/[0.07] text-slate-500"
            }`}
          >
            <Icon className="size-2.5" />
            {label}
          </span>
        ))}
        <button
          type="button"
          disabled={pending}
          onClick={() => startTransition(() => void removeDeviceAction(device.id))}
          className="ml-1 rounded-md p-1.5 text-slate-600 transition hover:bg-rose-400/10 hover:text-rose-300"
          aria-label={`Remove ${device.name}`}
        >
          <Trash2 className="size-3.5" />
        </button>
      </div>
    </li>
  );
}
