"use client";

import { useNowBucket } from "@/lib/use-now";

import { useCallback, useEffect, useRef, useState } from "react";
import {
  Check,
  Download,
  FileText,
  Loader2,
  ShieldCheck,
  UploadCloud,
  X,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { formatBytes, relativeTime } from "@/lib/utils";
import type { SharedFile } from "@/lib/domain";
import { MAX_FILE_BYTES_CLIENT } from "@/lib/constants";

export function FilePanel({
  sessionId,
  selfId,
  active,
  onAudit,
}: {
  sessionId: string;
  selfId: string;
  active: boolean;
  onAudit: () => void;
}) {
  const now = useNowBucket();
  const [files, setFiles] = useState<SharedFile[]>([]);
  const [uploading, setUploading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [busyId, setBusyId] = useState<string | null>(null);
  const inputRef = useRef<HTMLInputElement>(null);

  const load = useCallback(async () => {
    const res = await fetch(`/api/sessions/${sessionId}/files`, { cache: "no-store" });
    if (res.ok) {
      const data = (await res.json()) as { files: SharedFile[] };
      setFiles(data.files);
    }
  }, [sessionId]);

  useEffect(() => {
    if (!active) return;
    // Initial load is kicked off outside the effect body's synchronous path so
    // the state update lands in an async tick, then polling takes over.
    const first = setTimeout(() => void load(), 0);
    const timer = setInterval(() => void load(), 5000);
    return () => {
      clearTimeout(first);
      clearInterval(timer);
    };
  }, [active, load]);

  async function upload(file: File) {
    setError(null);
    if (file.size > MAX_FILE_BYTES_CLIENT) {
      setError("Files must be 25 MB or smaller.");
      return;
    }
    setUploading(true);
    try {
      const form = new FormData();
      form.append("file", file);
      const res = await fetch(`/api/sessions/${sessionId}/files`, { method: "POST", body: form });
      const data = (await res.json()) as { error?: string };
      if (!res.ok) setError(data.error ?? "Upload failed.");
      else {
        onAudit();
        await load();
      }
    } catch {
      setError("Upload failed — check your connection.");
    } finally {
      setUploading(false);
      if (inputRef.current) inputRef.current.value = "";
    }
  }

  async function respond(id: string, accept: boolean) {
    setBusyId(id);
    try {
      const res = await fetch(`/api/files/${id}`, {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ accept }),
      });
      if (res.ok) {
        onAudit();
        await load();
      }
    } finally {
      setBusyId(null);
    }
  }

  async function download(id: string) {
    setBusyId(id);
    try {
      const res = await fetch(`/api/files/${id}`, { cache: "no-store" });
      const data = (await res.json()) as { url?: string; error?: string };
      if (data.url) {
        window.open(data.url, "_blank", "noopener,noreferrer");
        onAudit();
      } else if (data.error) {
        setError(data.error);
      }
    } finally {
      setBusyId(null);
    }
  }

  return (
    <div className="p-5">
      {!active ? (
        <p className="mb-4 rounded-xl border border-white/[0.07] bg-white/[0.02] px-3.5 py-2.5 text-[12px] text-slate-400">
          File transfer unlocks once the session is active and the owner has granted file
          transfer consent.
        </p>
      ) : null}

      <label
        className={`flex cursor-pointer flex-col items-center justify-center rounded-xl border border-dashed px-4 py-7 text-center transition ${
          active
            ? "border-white/15 hover:border-brand-400/50 hover:bg-brand-400/[0.03]"
            : "pointer-events-none border-white/[0.07] opacity-50"
        }`}
      >
        <input
          ref={inputRef}
          type="file"
          className="sr-only"
          disabled={!active || uploading}
          onChange={(e) => {
            const file = e.target.files?.[0];
            if (file) void upload(file);
          }}
        />
        {uploading ? (
          <Loader2 className="size-5 animate-spin text-brand-300" />
        ) : (
          <UploadCloud className="size-5 text-slate-400" />
        )}
        <span className="mt-2 text-[12px] font-medium text-slate-200">
          {uploading ? "Uploading…" : "Offer a file"}
        </span>
        <span className="mt-0.5 text-[11px] text-slate-500">
          Max 25 MB · images, PDFs, text, zip · recipient must approve
        </span>
      </label>

      {error ? (
        <p className="mt-3 rounded-lg border border-rose-400/25 bg-rose-400/[0.06] px-3 py-2 text-[11px] text-rose-200">
          {error}
        </p>
      ) : null}

      <ul className="mt-4 space-y-2">
        {files.length === 0 ? (
          <li className="rounded-xl border border-white/[0.06] px-3.5 py-6 text-center text-[11px] text-slate-500">
            No files in this session yet.
          </li>
        ) : null}
        {files.map((file) => {
          const mine = file.uploader_id === selfId;
          return (
            <li
              key={file.id}
              className="flex items-start gap-3 rounded-xl border border-white/[0.07] bg-white/[0.02] px-3.5 py-3"
            >
              <span className="mt-0.5 flex size-8 shrink-0 items-center justify-center rounded-lg bg-white/[0.04] text-slate-400">
                <FileText className="size-4" />
              </span>
              <div className="min-w-0 flex-1">
                <p className="truncate text-[12px] font-medium text-slate-200">{file.name}</p>
                <p className="text-[10px] text-slate-500">
                  {formatBytes(file.size)} · {mine ? "from you" : `from ${file.uploader_name}`} ·{" "}
                  {relativeTime(file.created_at, now)}
                </p>
                <p className="mt-0.5 truncate font-mono text-[9px] text-slate-600" title={file.sha256}>
                  sha256 {file.sha256.slice(0, 16)}…
                </p>
                <div className="mt-1.5">
                  {file.status === "awaiting_approval" ? (
                    <Badge tone="warning">Awaiting approval</Badge>
                  ) : file.status === "accepted" ? (
                    <Badge tone="success">
                      <ShieldCheck className="size-3" /> Approved
                    </Badge>
                  ) : (
                    <Badge tone="danger">Rejected</Badge>
                  )}
                </div>
              </div>
              <div className="flex shrink-0 flex-col gap-1.5">
                {file.status === "awaiting_approval" && !mine ? (
                  <>
                    <Button
                      size="sm"
                      variant="success"
                      loading={busyId === file.id}
                      onClick={() => respond(file.id, true)}
                      icon={<Check className="size-3" />}
                    >
                      Accept
                    </Button>
                    <Button
                      size="sm"
                      variant="ghost"
                      disabled={busyId === file.id}
                      onClick={() => respond(file.id, false)}
                      icon={<X className="size-3" />}
                    >
                      Reject
                    </Button>
                  </>
                ) : null}
                {file.status === "accepted" ? (
                  <Button
                    size="sm"
                    variant="secondary"
                    loading={busyId === file.id}
                    onClick={() => download(file.id)}
                    icon={<Download className="size-3" />}
                  >
                    Download
                  </Button>
                ) : null}
                {file.status === "awaiting_approval" && mine ? (
                  <span className="max-w-20 text-right text-[10px] leading-tight text-slate-500">
                    waiting for recipient
                  </span>
                ) : null}
              </div>
            </li>
          );
        })}
      </ul>
    </div>
  );
}
