/**
 * WebRTC screen-sharing wrapper.
 *
 * Two transport modes:
 *  - `supabase`: signalling over a Supabase Realtime broadcast channel
 *    (`session:{id}`), authorised by RLS in 0003_realtime.sql.
 *  - `loopback`: signalling over the app's own authenticated HTTP polling
 *    endpoint, used by the demo backend.
 *
 * Media is always peer-to-peer DTLS-SRTP. TURN credentials are fetched from
 * /api/rtc/turn so long-lived secrets never ship to the browser.
 */

export type SignalKind = "offer" | "answer" | "ice" | "bye" | "reaction" | "meta";

export interface SignalMessage {
  kind: SignalKind;
  from: string;
  payload: unknown;
  at: number;
}

export interface Transport {
  send(message: SignalMessage): void;
  close(): void;
  selfId: string;
}

export interface RtcConfig {
  iceServers: RTCIceServer[];
  hasTurn: boolean;
}

const DEFAULT_ICE: RTCIceServer[] = [
  { urls: ["stun:stun.l.google.com:19302", "stun:stun1.l.google.com:19302"] },
];

export async function fetchRtcConfig(): Promise<RtcConfig> {
  try {
    const res = await fetch("/api/rtc/turn", { cache: "no-store" });
    if (res.ok) {
      const data = (await res.json()) as { iceServers?: RTCIceServer[]; hasTurn?: boolean };
      if (data.iceServers?.length) {
        return { iceServers: data.iceServers, hasTurn: Boolean(data.hasTurn) };
      }
    }
  } catch {
    // fall through to STUN-only
  }
  return { iceServers: DEFAULT_ICE, hasTurn: false };
}

/** Polling transport for the demo backend. */
export function createPollingTransport(
  sessionId: string,
  selfId: string,
  onMessage: (m: SignalMessage) => void,
): Transport {
  let cursor = 0;
  let stopped = false;
  let timer: ReturnType<typeof setTimeout> | null = null;

  async function tick() {
    if (stopped) return;
    try {
      const res = await fetch(`/api/sessions/${sessionId}/signal?cursor=${cursor}`, {
        cache: "no-store",
      });
      if (res.ok) {
        const data = (await res.json()) as { messages: SignalMessage[]; cursor: number };
        cursor = data.cursor;
        for (const m of data.messages) {
          if (m.from !== selfId) onMessage(m);
        }
      }
    } catch {
      // transient; retry on next tick
    }
    if (!stopped) timer = setTimeout(tick, 700);
  }
  timer = setTimeout(tick, 300);

  return {
    selfId,
    send(message) {
      void fetch(`/api/sessions/${sessionId}/signal`, {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify(message),
      }).catch(() => {});
    },
    close() {
      stopped = true;
      if (timer) clearTimeout(timer);
    },
  };
}

export interface ScreenShareHandlers {
  onRemoteStream: (stream: MediaStream | null) => void;
  onState: (state: RTCPeerConnectionState) => void;
  onEnded: () => void;
}

export class ScreenSharePeer {
  private pc: RTCPeerConnection | null = null;
  private transport: Transport;
  private handlers: ScreenShareHandlers;
  private polite: boolean;
  private makingOffer = false;
  private ignoreOffer = false;
  private config: RtcConfig;
  private pendingCandidates: RTCIceCandidateInit[] = [];
  private stopped = false;

  constructor(opts: {
    transport: Transport;
    handlers: ScreenShareHandlers;
    polite: boolean;
    config: RtcConfig;
  }) {
    this.transport = opts.transport;
    this.handlers = opts.handlers;
    this.polite = opts.polite;
    this.config = opts.config;
  }

  private ensurePeer() {
    if (this.pc) return this.pc;
    const pc = new RTCPeerConnection({
      iceServers: this.config.iceServers,
      bundlePolicy: "max-bundle",
      iceCandidatePoolSize: 2,
    });
    pc.onicecandidate = (event) => {
      if (event.candidate) {
        this.transport.send({
          kind: "ice",
          from: this.transport.selfId,
          payload: event.candidate.toJSON(),
          at: Date.now(),
        });
      }
    };
    pc.ontrack = (event) => {
      const [stream] = event.streams;
      if (stream) this.handlers.onRemoteStream(stream);
    };
    pc.onconnectionstatechange = () => {
      this.handlers.onState(pc.connectionState);
      if (pc.connectionState === "failed" || pc.connectionState === "closed") {
        this.handlers.onRemoteStream(null);
      }
    };
    pc.onnegotiationneeded = async () => {
      try {
        this.makingOffer = true;
        await pc.setLocalDescription();
        if (pc.localDescription) {
          this.transport.send({
            kind: "offer",
            from: this.transport.selfId,
            payload: pc.localDescription.toJSON(),
            at: Date.now(),
          });
        }
      } finally {
        this.makingOffer = false;
      }
    };
    this.pc = pc;
    return pc;
  }

  /** Share this browser's screen/tab via getDisplayMedia (real capture). */
  async startSharing(): Promise<MediaStream> {
    if (!navigator.mediaDevices?.getDisplayMedia) {
      throw new Error("This browser does not support screen sharing (getDisplayMedia).");
    }
    const stream = await navigator.mediaDevices.getDisplayMedia({
      video: { frameRate: { ideal: 15, max: 24 }, width: { max: 1920 } },
      audio: false,
    });
    const pc = this.ensurePeer();
    for (const track of stream.getVideoTracks()) {
      const existing = pc.getSenders().find((s) => s.track?.kind === "video");
      if (existing) await existing.replaceTrack(track);
      else pc.addTrack(track, stream);
      track.onended = () => {
        this.transport.send({
          kind: "bye",
          from: this.transport.selfId,
          payload: { reason: "screen_stopped" },
          at: Date.now(),
        });
        this.handlers.onEnded();
        this.stopSharing(stream);
      };
    }
    return stream;
  }

  async stopSharing(stream?: MediaStream | null) {
    stream?.getTracks().forEach((t) => t.stop());
    const pc = this.pc;
    if (!pc) return;
    for (const sender of pc.getSenders()) {
      if (sender.track) {
        try {
          await sender.replaceTrack(null);
        } catch {
          // ignore
        }
        sender.track.stop();
      }
    }
  }

  /** Receiver side: create a recvonly transceiver and wait for the offer. */
  prepareReceiver() {
    const pc = this.ensurePeer();
    if (!pc.getTransceivers().some((t) => t.receiver.track?.kind === "video" || t.receiver.track?.kind === "audio")) {
      pc.addTransceiver("video", { direction: "recvonly" });
    }
  }

  async handleSignal(message: SignalMessage) {
    if (this.stopped) return;
    const pc = this.ensurePeer();
    try {
      if (message.kind === "offer" || message.kind === "answer") {
        const description = message.payload as RTCSessionDescriptionInit;
        const offerCollision =
          description.type === "offer" && (this.makingOffer || pc.signalingState !== "stable");
        this.ignoreOffer = !this.polite && offerCollision;
        if (this.ignoreOffer) return;
        if (offerCollision) {
          await Promise.all([
            pc.setLocalDescription({ type: "rollback" } as RTCSessionDescriptionInit),
            pc.setRemoteDescription(description),
          ]);
        } else {
          await pc.setRemoteDescription(description);
        }
        if (description.type === "offer") {
          await pc.setLocalDescription();
          if (pc.localDescription) {
            this.transport.send({
              kind: "answer",
              from: this.transport.selfId,
              payload: pc.localDescription.toJSON(),
              at: Date.now(),
            });
          }
        }
        for (const candidate of this.pendingCandidates.splice(0)) {
          await pc.addIceCandidate(candidate).catch(() => {});
        }
      } else if (message.kind === "ice") {
        const candidate = message.payload as RTCIceCandidateInit;
        if (!pc.remoteDescription) {
          this.pendingCandidates.push(candidate);
        } else {
          await pc.addIceCandidate(candidate).catch(() => {});
        }
      } else if (message.kind === "bye") {
        this.handlers.onRemoteStream(null);
        this.handlers.onEnded();
      }
    } catch {
      // Malformed or out-of-order messages are dropped by design.
    }
  }

  close() {
    this.stopped = true;
    this.transport.close();
    this.pc?.getSenders().forEach((s) => s.track?.stop());
    this.pc?.close();
    this.pc = null;
  }
}

export const BROWSER_SUPPORT = (() => {
  if (typeof navigator === "undefined") return { supported: true, reason: "" };
  const md = navigator.mediaDevices as MediaDevices | undefined;
  if (!md?.getDisplayMedia) {
    return {
      supported: false,
      reason: "This browser has no getDisplayMedia. Use desktop Chrome, Edge or Firefox.",
    };
  }
  if (typeof RTCPeerConnection === "undefined") {
    return { supported: false, reason: "WebRTC is unavailable in this browser." };
  }
  return { supported: true, reason: "" };
})();
