"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import {
  Cast,
  CircleStop,
  Loader2,
  MonitorOff,
  MonitorPlay,
  Pause,
  Play,
  ShieldAlert,
  Smartphone,
  Wifi,
  WifiOff,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { cn } from "@/lib/utils";
import {
  BROWSER_SUPPORT,
  ScreenSharePeer,
  createPollingTransport,
  fetchRtcConfig,
  type RtcConfig,
  type SignalMessage,
  type Transport,
} from "@/lib/webrtc";
import type { RemoteSession } from "@/lib/domain";
import { ShareConsentModal as ShareModal } from "./share-consent-modal";

type Phase = "idle" | "waiting_peer" | "requesting" | "connecting" | "live" | "error";

const CONNECTION_LABEL: Record<RTCPeerConnectionState, string> = {
  new: "Negotiating",
  connecting: "Connecting",
  connected: "Connected",
  disconnected: "Reconnecting",
  failed: "Failed",
  closed: "Closed",
};

export function ScreenStage({
  session,
  selfId,
  isOwner,
  paused,
  onAudit,
}: {
  session: RemoteSession & { participants: { user_id: string }[] };
  selfId: string;
  isOwner: boolean;
  paused: boolean;
  onAudit: () => void;
}) {
  const selfVideo = useRef<HTMLVideoElement>(null);
  const remoteVideo = useRef<HTMLVideoElement>(null);
  const peerRef = useRef<ScreenSharePeer | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const [phase, setPhase] = useState<Phase>("idle");
  const [remotePhase, setRemotePhase] = useState<Phase>("idle");
  const [connection, setConnection] = useState<RTCPeerConnectionState>("new");
  const [error, setError] = useState<string | null>(null);
  const [sharing, setSharing] = useState(false);
  const [config, setConfig] = useState<RtcConfig | null>(null);
  const [confirmed, setConfirmed] = useState(false);

  const peerConnected = session.participants.length >= 2;
  const isDemo = session.demo;
  const screenGranted = session.consents.find((c) => c.capability === "screen_view")?.state === "granted";

  useEffect(() => {
    void fetchRtcConfig().then(setConfig);
  }, []);

  const attachTransport = useCallback(
    (onEnded: () => void) => {
      if (!config) return null;
      const transport: Transport = createPollingTransport(
        session.id,
        selfId,
        (message: SignalMessage) => {
          if (message.kind === "bye") {
            setRemotePhase("idle");
          }
          void peerRef.current?.handleSignal(message);
        },
      );
      const peer = new ScreenSharePeer({
        transport,
        polite: isOwner,
        config,
        handlers: {
          onRemoteStream: (stream) => {
            if (remoteVideo.current) remoteVideo.current.srcObject = stream;
            setRemotePhase(stream ? "live" : "idle");
          },
          onState: (state) => {
            setConnection(state);
            if (state === "connected") setPhase((p) => (p === "connecting" ? "live" : p));
          },
          onEnded,
        },
      });
      peer.prepareReceiver();
      peerRef.current = peer;
      return peer;
    },
    [config, isOwner, selfId, session.id],
  );

  useEffect(() => {
    return () => {
      peerRef.current?.close();
      streamRef.current?.getTracks().forEach((t) => t.stop());
    };
  }, []);

  async function startSharing() {
    setError(null);
    if (!peerConnected) {
      setError("Wait for the support agent to join before sharing.");
      return;
    }
    if (!config) {
      setError("Still preparing the connection. Try again in a moment.");
      return;
    }
    setPhase("requesting");
    const peer = peerRef.current ?? attachTransport(() => {
      streamRef.current?.getTracks().forEach((t) => t.stop());
      streamRef.current = null;
      setSharing(false);
      setPhase("idle");
    });
    if (!peer) {
      setPhase("error");
      setError("Could not initialise the peer connection.");
      return;
    }
    try {
      const stream = await peer.startSharing();
      streamRef.current = stream;
      if (selfVideo.current) {
        selfVideo.current.srcObject = stream;
        selfVideo.current.play().catch(() => {});
      }
      setSharing(true);
      setPhase("connecting");
      onAudit();
      stream.getVideoTracks()[0]?.addEventListener("ended", () => {
        setSharing(false);
        setPhase("idle");
        onAudit();
      });
    } catch (err) {
      setPhase("error");
      setSharing(false);
      setError(
        err instanceof Error && err.name === "NotAllowedError"
          ? "Screen share was cancelled or blocked. Android and your browser require explicit approval."
          : err instanceof Error
            ? err.message
            : "Screen share failed.",
      );
    }
  }

  async function stopSharing() {
    await peerRef.current?.stopSharing(streamRef.current);
    streamRef.current = null;
    setSharing(false);
    setPhase("idle");
    if (selfVideo.current) selfVideo.current.srcObject = null;
    onAudit();
  }

  if (!isDemo) {
    return (
      <div className="relative flex aspect-video items-center justify-center overflow-hidden rounded-2xl border border-white/[0.08] bg-ink-950">
        <div className="scanline absolute inset-0" />
        <div className="relative z-10 max-w-md px-6 text-center">
          <span className="mx-auto mb-4 flex size-12 items-center justify-center rounded-2xl border border-white/10 bg-white/[0.04] text-slate-400">
            <Smartphone className="size-6" />
          </span>
          <h3 className="text-sm font-semibold text-white">Android capture pipeline</h3>
          <p className="mt-2 text-[12px] leading-relaxed text-slate-400">
            On the Supabase backend the screen arrives from the Kotlin companion app via
            MediaProjection and WebRTC. Open the session on the enrolled Android device, or use
            the browser demo mode to preview the streaming pipeline here.
          </p>
          <div className="mt-4 flex flex-wrap items-center justify-center gap-2">
            <Badge tone="warning">Companion app required</Badge>
            <Badge tone="neutral">MediaProjection consent</Badge>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-3">
      <div className="relative aspect-video overflow-hidden rounded-2xl border border-white/[0.08] bg-ink-950">
        {/* Remote stream */}
        <video
          ref={remoteVideo}
          playsInline
          autoPlay
          muted
          className={cn(
            "absolute inset-0 size-full object-contain transition-opacity",
            remotePhase === "live" ? "opacity-100" : "opacity-0",
          )}
        />
        {remotePhase !== "live" ? (
          <div className="absolute inset-0 grid-noise opacity-40" />
        ) : null}

        {remotePhase !== "live" ? (
          <div className="relative z-10 flex h-full flex-col items-center justify-center px-6 text-center">
            <span
              className={cn(
                "mb-4 flex size-14 items-center justify-center rounded-2xl border",
                sharing
                  ? "border-rose-400/30 bg-rose-400/10 text-rose-300"
                  : "border-white/10 bg-white/[0.04] text-slate-500",
              )}
            >
              {sharing ? <MonitorPlay className="size-6" /> : <MonitorOff className="size-6" />}
            </span>
            <h3 className="text-sm font-semibold text-white">
              {sharing
                ? "Sharing — waiting for the agent's stream to appear"
                : peerConnected
                  ? "No screen is being shared"
                  : "Waiting for the other participant"}
            </h3>
            <p className="mt-1.5 max-w-sm text-[12px] leading-relaxed text-slate-500">
              {sharing
                ? "Your stream is live. The agent sees it once negotiation completes."
                : peerConnected
                  ? screenGranted
                    ? "Screen consent is granted. The owner starts the share from the controls below."
                    : "The device owner must approve screen viewing before anything is captured."
                  : "Share this session code with the other person. Nothing is captured until they join and consent."}
            </p>
          </div>
        ) : null}

        {/* Live badge */}
        {remotePhase === "live" ? (
          <div className="absolute left-3 top-3 z-20 flex items-center gap-2">
            <span className="inline-flex items-center gap-1.5 rounded-full bg-rose-500/90 px-2.5 py-1 text-[10px] font-semibold uppercase tracking-wider text-white">
              <span className="size-1.5 animate-pulse rounded-full bg-white" /> Live
            </span>
            <span className="rounded-full bg-ink-950/80 px-2.5 py-1 text-[10px] text-slate-300 backdrop-blur">
              {CONNECTION_LABEL[connection]}
            </span>
          </div>
        ) : null}

        {paused ? (
          <div className="absolute inset-0 z-20 flex items-center justify-center bg-ink-950/85 backdrop-blur-sm">
            <div className="text-center">
              <Pause className="mx-auto size-6 text-amber-300" />
              <p className="mt-2 text-sm font-semibold text-white">Streaming paused</p>
              <p className="text-[11px] text-slate-400">The device owner paused this session.</p>
            </div>
          </div>
        ) : null}

        {/* Self preview */}
        {sharing ? (
          <div className="absolute bottom-3 right-3 z-20 w-32 overflow-hidden rounded-lg border border-white/15 bg-ink-900 shadow-xl sm:w-44">
            <video ref={selfVideo} muted playsInline autoPlay className="aspect-video object-cover" />
            <div className="flex items-center gap-1 bg-ink-950/90 px-2 py-1 text-[9px] text-slate-400">
              <Cast className="size-2.5" /> Your screen
            </div>
          </div>
        ) : null}

        {phase === "requesting" ? (
          <div className="absolute inset-0 z-30 flex items-center justify-center bg-ink-950/70 backdrop-blur-sm">
            <div className="flex items-center gap-2 text-[12px] text-slate-300">
              <Loader2 className="size-4 animate-spin" /> Waiting for your browser picker…
            </div>
          </div>
        ) : null}
      </div>

      {error ? (
        <div className="flex items-start gap-2 rounded-xl border border-rose-400/25 bg-rose-400/[0.06] px-3.5 py-2.5 text-[12px] text-rose-200">
          <ShieldAlert className="mt-0.5 size-3.5 shrink-0" />
          {error}
        </div>
      ) : null}

      <div className="flex flex-wrap items-center gap-2">
        {isOwner ? (
          !sharing ? (
            <Button
              onClick={() => setConfirmed(true)}
              disabled={!peerConnected || !BROWSER_SUPPORT.supported || paused}
              icon={<MonitorPlay className="size-4" />}
            >
              Start screen share
            </Button>
          ) : (
            <Button variant="danger" onClick={stopSharing} icon={<CircleStop className="size-4" />}>
              Stop sharing
            </Button>
          )
        ) : (
          <Badge tone={remotePhase === "live" ? "success" : "neutral"} dot={remotePhase === "live"}>
            {remotePhase === "live" ? "Receiving live screen" : "Waiting for screen"}
          </Badge>
        )}

        <div className="flex items-center gap-1.5 rounded-lg border border-white/[0.07] px-2.5 py-1.5 text-[11px] text-slate-400">
          {connection === "connected" ? (
            <Wifi className="size-3 text-emerald-400" />
          ) : (
            <WifiOff className="size-3 text-slate-500" />
          )}
          {remotePhase === "live" ? CONNECTION_LABEL[connection] : "Idle"}
          <span className="mx-1 h-3 w-px bg-white/10" />
          {config?.hasTurn ? "TURN relay ready" : "STUN only"}
        </div>

        {!BROWSER_SUPPORT.supported ? (
          <span className="text-[11px] text-amber-300">{BROWSER_SUPPORT.reason}</span>
        ) : null}

        {sharing && !isOwner ? (
          <Badge tone="warning">
            <Play className="size-3" /> Owner sharing
          </Badge>
        ) : null}
      </div>

      <ShareModal
        open={confirmed}
        capabilities={session.requested_capabilities}
        onCancel={() => setConfirmed(false)}
        onConfirm={() => {
          setConfirmed(false);
          void startSharing();
        }}
      />
    </div>
  );
}
