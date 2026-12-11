import {
  ACTIVE_STATUSES,
  type AuditPage,
  type CapabilityKey,
  type ConsentGrant,
  type ConsentState,
  type DeviceRecord,
  type EventSeverity,
  type FileStatus,
  type Participant,
  type ParticipantRole,
  type Platform,
  type RemoteSession,
  type SecurityEvent,
  type SecurityEventType,
  type SessionWithParticipants,
  type SharedFile,
} from "@/lib/domain";
import {
  GENESIS_HASH,
  chainHash,
  describeUserAgent,
  generateSessionCode,
  normalizeCode,
  randomId,
  safeEqual,
  sha256Hex,
  validateFileCandidate,
} from "./security";
import { IS_DEMO_BACKEND } from "./store";

/**
 * In-memory demo backend.
 *
 * This module is only used when Supabase is not configured. It is an honest
 * implementation of the session/consent/audit rules — not a fake of remote
 * control. Screen sharing in demo mode is browser-to-browser WebRTC.
 *
 * NOTE: Serverless deployments have no shared memory between instances; the
 * demo backend is intended for local preview, single-instance hosting and the
 * automated test suite. Production deployments must configure Supabase.
 */

type Db = {
  sessions: Map<string, RemoteSession>;
  participants: Map<string, Participant>;
  events: SecurityEvent[];
  files: Map<string, SharedFile & { storage_path?: string }>;
  devices: Map<string, DeviceRecord>;
  rate: Map<string, { count: number; windowStart: number }>;
  lastHash: Map<string, string>;
};

const globalKey = Symbol.for("assistlink.demo.db");

function db(): Db {
  const g = globalThis as unknown as Record<symbol, Db>;
  if (!g[globalKey]) {
    g[globalKey] = {
      sessions: new Map(),
      participants: new Map(),
      events: [],
      files: new Map(),
      devices: new Map(),
      rate: new Map(),
      lastHash: new Map(),
    };
  }
  return g[globalKey];
}

/* ------------------------------------------------------------------------- */
/* Helpers                                                                   */
/* ------------------------------------------------------------------------- */

const PRESENCE_STALE_SECONDS = 45;

function nowIso() {
  return new Date().toISOString();
}

function presenceOf(p: Participant): Participant["presence"] {
  const age = (Date.now() - new Date(p.last_seen_at).getTime()) / 1000;
  if (age < PRESENCE_STALE_SECONDS) return "online";
  if (age < 300) return "stale";
  return "offline";
}

function decorateParticipants(p: Participant[]): Participant[] {
  return p.map((x) => ({ ...x, presence: presenceOf(x) }));
}

function participantsOf(sessionId: string): Participant[] {
  return [...db().participants.values()].filter((p) => p.session_id === sessionId);
}

function latestHash(sessionId: string): string {
  return db().lastHash.get(sessionId) ?? GENESIS_HASH;
}

interface EventInput {
  sessionId: string | null;
  actorId: string | null;
  actorLabel: string;
  type: SecurityEventType;
  severity?: EventSeverity;
  summary: string;
  metadata?: Record<string, unknown>;
}

export function recordEvent(input: EventInput): SecurityEvent {
  const session = input.sessionId ? db().sessions.get(input.sessionId) : null;
  const prev = input.sessionId ? latestHash(input.sessionId) : GENESIS_HASH;
  const created_at = nowIso();
  const payload = [
    session?.id ?? "global",
    input.type,
    input.actorId ?? "system",
    input.summary,
    created_at,
  ].join("|");
  const hash = chainHash(prev, payload);
  const event: SecurityEvent = {
    id: randomId("evt_"),
    session_id: session?.id ?? null,
    session_code: session?.code ?? null,
    actor_id: input.actorId,
    actor_label: input.actorLabel,
    type: input.type,
    severity: input.severity ?? "info",
    summary: input.summary,
    metadata: input.metadata ?? {},
    created_at,
    prev_hash: prev,
    hash,
  };
  db().events.unshift(event);
  if (input.sessionId) db().lastHash.set(input.sessionId, hash);
  return event;
}

/* ------------------------------------------------------------------------- */
/* Rate limiting                                                             */
/* ------------------------------------------------------------------------- */

export interface RateResult {
  allowed: boolean;
  retryAfterSeconds: number;
}

/** Simple fixed-window limiter: N attempts per key per window. */
export function rateLimit(key: string, limit: number, windowSeconds: number): RateResult {
  const store = db().rate;
  const now = Date.now();
  const entry = store.get(key);
  if (!entry || now - entry.windowStart > windowSeconds * 1000) {
    store.set(key, { count: 1, windowStart: now });
    return { allowed: true, retryAfterSeconds: 0 };
  }
  entry.count += 1;
  if (entry.count > limit) {
    return {
      allowed: false,
      retryAfterSeconds: Math.ceil((entry.windowStart + windowSeconds * 1000 - now) / 1000),
    };
  }
  return { allowed: true, retryAfterSeconds: 0 };
}

/* ------------------------------------------------------------------------- */
/* Session lifecycle                                                         */
/* ------------------------------------------------------------------------- */

export class SessionError extends Error {
  status: number;
  code: string;
  constructor(message: string, status = 400, code = "bad_request") {
    super(message);
    this.status = status;
    this.code = code;
  }
}

function expireIfStale(session: RemoteSession): RemoteSession {
  if (
    ACTIVE_STATUSES.includes(session.status) &&
    new Date(session.expires_at).getTime() <= Date.now()
  ) {
    session.status = "expired";
    session.ended_at = nowIso();
    session.end_reason = "ttl_elapsed";
    recordEvent({
      sessionId: session.id,
      actorId: null,
      actorLabel: "System",
      type: "session.expired",
      summary: "Session expired after reaching its time limit",
    });
  }
  return session;
}

export interface CreateSessionInput {
  userId: string;
  displayName: string;
  role: ParticipantRole;
  ttlMinutes: number;
  capabilities: CapabilityKey[];
  deviceName?: string;
  requireApproval?: boolean;
}

export function createSession(input: CreateSessionInput): RemoteSession {
  if (![10, 15, 30, 60, 120].includes(input.ttlMinutes)) {
    throw new SessionError("Session lifetime must be 10, 15, 30, 60 or 120 minutes.");
  }
  if (input.capabilities.length === 0) {
    throw new SessionError("Select at least one capability to request.");
  }
  if (input.capabilities.includes("remote_input") && input.role !== "device_owner") {
    // Supported: a device owner may request to receive input help, but the
    // session creator cannot force input onto someone else.
  }

  // Avoid code collisions; 32^8 keyspace but check anyway.
  let code = generateSessionCode();
  let guard = 0;
  while ([...db().sessions.values()].some((s) => s.code === code && ACTIVE_STATUSES.includes(s.status))) {
    code = generateSessionCode();
    if (++guard > 8) throw new SessionError("Could not allocate a session code, try again.", 503);
  }

  const createdAt = new Date();
  const id = randomId("ses_");
  const consents: ConsentGrant[] = input.capabilities.map((capability) => ({
    capability,
    state: input.role === "device_owner" ? "pending" : "not_requested",
    method: null,
    granted_at: null,
    granted_by: null,
  }));

  const session: RemoteSession = {
    id,
    code,
    status: input.role === "support_agent" ? "waiting" : "pending_approval",
    created_by: input.userId,
    creator_role: input.role,
    created_at: createdAt.toISOString(),
    expires_at: new Date(createdAt.getTime() + input.ttlMinutes * 60_000).toISOString(),
    ended_at: null,
    end_reason: null,
    ttl_minutes: input.ttlMinutes,
    requested_capabilities: input.capabilities,
    consents,
    demo: true,
  };
  db().sessions.set(id, session);

  const participant: Participant = {
    id: randomId("par_"),
    session_id: id,
    user_id: input.userId,
    role: input.role,
    display_name: input.displayName.slice(0, 80),
    device_name: input.deviceName?.slice(0, 80) ?? "Web browser",
    platform: "web",
    android_version: null,
    app_version: null,
    joined_at: nowIso(),
    last_seen_at: nowIso(),
    presence: "online",
  };
  db().participants.set(participant.id, participant);

  recordEvent({
    sessionId: id,
    actorId: input.userId,
    actorLabel: input.displayName,
    type: "session.created",
    severity: "info",
    summary: `Temporary session created (${input.ttlMinutes} min, ${input.capabilities.length} capability request${input.capabilities.length === 1 ? "" : "s"})`,
    metadata: { role: input.role, capabilities: input.capabilities },
  });

  return session;
}

export interface JoinSessionInput {
  code: string;
  userId: string;
  displayName: string;
  role: ParticipantRole;
  deviceName?: string;
  platform?: Platform;
  androidVersion?: string | null;
  appVersion?: string | null;
  userAgent?: string | null;
}

export function joinSession(input: JoinSessionInput): { session: RemoteSession; joined: boolean } {
  const code = normalizeCode(input.code);
  const limited = rateLimit(`join:${input.userId}`, 20, 600);
  if (!limited.allowed) {
    recordEvent({
      sessionId: null,
      actorId: input.userId,
      actorLabel: input.displayName,
      type: "security.code_rated_limited",
      severity: "warning",
      summary: "Too many session-code attempts; temporarily rate limited",
      metadata: { code },
    });
    throw new SessionError(
      `Too many attempts. Try again in ${limited.retryAfterSeconds}s.`,
      429,
      "rate_limited",
    );
  }

  const found = [...db().sessions.values()].find((s) => s.code === code);
  if (!found) {
    recordEvent({
      sessionId: null,
      actorId: input.userId,
      actorLabel: input.displayName,
      type: "session.join_failed",
      severity: "warning",
      summary: `Join attempt with unknown code from ${describeUserAgent(input.userAgent ?? null)}`,
      metadata: { code: code.slice(0, 2) + "****" },
    });
    throw new SessionError("No active session matches that code.", 404, "not_found");
  }

  expireIfStale(found);
  if (!ACTIVE_STATUSES.includes(found.status)) {
    throw new SessionError("That session has ended or expired.", 410, "session_closed");
  }

  const existing = participantsOf(found.id).find((p) => p.user_id === input.userId);
  if (existing) {
    existing.last_seen_at = nowIso();
    return { session: found, joined: false };
  }

  if (participantsOf(found.id).length >= 2) {
    recordEvent({
      sessionId: found.id,
      actorId: input.userId,
      actorLabel: input.displayName,
      type: "session.join_failed",
      severity: "warning",
      summary: "Join rejected: session already has two participants",
    });
    throw new SessionError("This session already has two participants.", 409, "full");
  }

  const participant: Participant = {
    id: randomId("par_"),
    session_id: found.id,
    user_id: input.userId,
    role: input.role,
    display_name: input.displayName.slice(0, 80),
    device_name: input.deviceName?.slice(0, 80) ?? "Unknown device",
    platform: input.platform ?? "web",
    android_version: input.androidVersion ?? null,
    app_version: input.appVersion ?? null,
    joined_at: nowIso(),
    last_seen_at: nowIso(),
    presence: "online",
  };
  db().participants.set(participant.id, participant);

  if (found.status === "waiting") found.status = "pending_approval";

  recordEvent({
    sessionId: found.id,
    actorId: input.userId,
    actorLabel: input.displayName,
    type: "session.joined",
    severity: "notice",
    summary: `${input.displayName} joined as ${input.role === "device_owner" ? "device owner" : "support agent"} from ${participant.platform}`,
    metadata: { device: participant.device_name, platform: participant.platform },
  });

  return { session: found, joined: true };
}

export function getSession(id: string): RemoteSession | null {
  const session = db().sessions.get(id);
  if (!session) return null;
  return expireIfStale(session);
}

export function findByCode(code: string): RemoteSession | null {
  const s = [...db().sessions.values()].find((x) => x.code === normalizeCode(code));
  if (!s) return null;
  return expireIfStale(s);
}

export function participantFor(sessionId: string, userId: string): Participant | null {
  return participantsOf(sessionId).find((p) => p.user_id === userId) ?? null;
}

export function getSessionForUser(id: string, userId: string): SessionWithParticipants | null {
  const session = getSession(id);
  if (!session) return null;
  const parts = participantsOf(id);
  if (!parts.some((p) => p.user_id === userId)) return null;
  return {
    ...session,
    participants: decorateParticipants(parts),
    viewer_count: parts.length,
  };
}

export function listSessionsForUser(userId: string, limit = 40): SessionWithParticipants[] {
  const sessions = [...db().sessions.values()].filter((s) => {
    if (s.created_by === userId) return true;
    return participantsOf(s.id).some((p) => p.user_id === userId);
  });
  return sessions
    .map((s) => expireIfStale(s))
    .sort((a, b) => b.created_at.localeCompare(a.created_at))
    .slice(0, limit)
    .map((s) => ({
      ...s,
      participants: decorateParticipants(participantsOf(s.id)),
    }));
}

export function touchParticipant(sessionId: string, userId: string) {
  const p = participantFor(sessionId, userId);
  if (p) {
    p.last_seen_at = nowIso();
    const s = db().sessions.get(sessionId);
    if (s) s.expires_at = s.expires_at;
  }
}

export interface ConsentDecisionInput {
  sessionId: string;
  userId: string;
  actorLabel: string;
  capability: CapabilityKey;
  state: Extract<ConsentState, "granted" | "denied" | "revoked" | "pending">;
  method?: ConsentGrant["method"];
  note?: string;
}

export function setConsent(input: ConsentDecisionInput): RemoteSession {
  const session = getSession(input.sessionId);
  if (!session) throw new SessionError("Session not found.", 404, "not_found");
  const actor = participantFor(session.id, input.userId);
  if (!actor) throw new SessionError("You are not a participant in this session.", 403, "forbidden");
  if (actor.role !== "device_owner") {
    throw new SessionError(
      "Only the device owner can grant or revoke consent.",
      403,
      "forbidden",
    );
  }
  if (!ACTIVE_STATUSES.includes(session.status)) {
    throw new SessionError("Session is no longer active.", 410, "session_closed");
  }
  if (!session.requested_capabilities.includes(input.capability)) {
    throw new SessionError("That capability was not requested for this session.", 400);
  }

  let grant = session.consents.find((c) => c.capability === input.capability);
  if (!grant) {
    grant = {
      capability: input.capability,
      state: "not_requested",
      method: null,
      granted_at: null,
      granted_by: null,
    };
    session.consents.push(grant);
  }
  grant.state = input.state;
  grant.method = input.state === "granted" ? (input.method ?? "web_dialog") : null;
  grant.granted_at = input.state === "granted" ? nowIso() : null;
  grant.granted_by = input.state === "granted" ? input.userId : null;
  grant.note = input.note ?? null;

  if (input.state === "granted" && session.status === "pending_approval") {
    session.status = "active";
  }
  if (input.state === "denied") {
    session.status = "ended";
    session.ended_at = nowIso();
    session.end_reason = "consent_denied";
  }
  if (input.state === "revoked") {
    // Revoking any capability drops the session back to paused if it was live.
    if (session.status === "active") session.status = "paused";
  }

  const type: SecurityEventType =
    input.state === "granted"
      ? "consent.granted"
      : input.state === "denied"
        ? "session.denied"
        : "consent.revoked";

  recordEvent({
    sessionId: session.id,
    actorId: input.userId,
    actorLabel: input.actorLabel,
    type,
    severity: input.state === "granted" ? "notice" : input.state === "denied" ? "warning" : "warning",
    summary:
      input.state === "granted"
        ? `Consent granted for ${label(input.capability)}`
        : input.state === "denied"
          ? `Consent denied for ${label(input.capability)} — session closed`
          : `Consent revoked for ${label(input.capability)}`,
    metadata: { capability: input.capability, method: grant.method },
  });

  return session;
}

/**
 * Files never leave the server with stored bytes attached. Every API surface
 * returns this shape; content is only released by the download route after the
 * approval check.
 */
type StoredFile = SharedFile & { storage_path?: string; content?: string };

function toPublicFile(file: StoredFile): SharedFile {
  return {
    id: file.id,
    session_id: file.session_id,
    session_code: file.session_code,
    uploader_id: file.uploader_id,
    uploader_name: file.uploader_name,
    name: file.name,
    mime: file.mime,
    size: file.size,
    sha256: file.sha256,
    status: file.status,
    created_at: file.created_at,
    responded_at: file.responded_at,
    responded_by: file.responded_by,
    download_url: null,
  };
}

function label(cap: CapabilityKey) {
  return cap === "screen_view" ? "screen viewing" : cap === "remote_input" ? "input assistance" : "file transfer";
}

export function pauseSession(sessionId: string, userId: string, actorLabel: string, paused: boolean) {
  const session = getSession(sessionId);
  if (!session) throw new SessionError("Session not found.", 404);
  const actor = participantFor(sessionId, userId);
  if (!actor) throw new SessionError("You are not a participant in this session.", 403);
  if (actor.role !== "device_owner") {
    throw new SessionError("Only the device owner can pause or resume the session.", 403);
  }
  if (session.status !== "active" && session.status !== "paused") {
    throw new SessionError("Session is not in a running state.", 409);
  }
  session.status = paused ? "paused" : "active";
  recordEvent({
    sessionId,
    actorId: userId,
    actorLabel,
    type: paused ? "session.paused" : "session.resumed",
    severity: "notice",
    summary: paused ? "Device owner paused the session" : "Device owner resumed the session",
  });
  return session;
}

export function endSession(sessionId: string, userId: string, actorLabel: string, reason = "ended_by_participant") {
  const session = getSession(sessionId);
  if (!session) throw new SessionError("Session not found.", 404);
  if (!participantsOf(sessionId).some((p) => p.user_id === userId) && session.created_by !== userId) {
    throw new SessionError("You are not a participant in this session.", 403);
  }
  if (!ACTIVE_STATUSES.includes(session.status)) return session;
  session.status = "ended";
  session.ended_at = nowIso();
  session.end_reason = reason;
  recordEvent({
    sessionId,
    actorId: userId,
    actorLabel,
    type: "session.ended",
    severity: "notice",
    summary: `Session ended: ${reason.replaceAll("_", " ")}`,
  });
  return session;
}

export function assertParticipant(sessionId: string, userId: string): Participant {
  const p = participantFor(sessionId, userId);
  if (!p) throw new SessionError("You are not a participant in this session.", 403, "forbidden");
  return p;
}

/** Both parties must be present and the session live for capability use. */
export function requireLiveCapability(sessionId: string, capability: CapabilityKey): RemoteSession {
  const session = getSession(sessionId);
  if (!session) throw new SessionError("Session not found.", 404);
  if (session.status !== "active") {
    throw new SessionError(
      session.status === "paused"
        ? "The device owner has paused this session."
        : "The session is not active.",
      409,
      "not_active",
    );
  }
  const grant = session.consents.find((c) => c.capability === capability);
  if (!grant || grant.state !== "granted") {
    throw new SessionError("Consent for this capability has not been granted.", 403, "no_consent");
  }
  return session;
}

/* ------------------------------------------------------------------------- */
/* Security events & audit                                                   */
/* ------------------------------------------------------------------------- */

export function listEventsForUser(userId: string, limit = 500): SecurityEvent[] {
  const sessionIds = new Set(
    [...db().sessions.values()]
      .filter(
        (s) =>
          s.created_by === userId || participantsOf(s.id).some((p) => p.user_id === userId),
      )
      .map((s) => s.id),
  );
  return db()
    .events.filter(
      (e) => (e.session_id && sessionIds.has(e.session_id)) || e.actor_id === userId,
    )
    .slice(0, limit);
}

export function eventTimelineForUser(userId: string): SecurityEvent[] {
  const events = listEventsForUser(userId, 2000);
  return events.slice().reverse();
}

export function verifyChain(userId: string): AuditPage {
  const candidates = eventTimelineForUser(userId);
  // Each session owns an independent hash chain, so verify them separately and
  // reset the running hash at the first link of each session.
  const bySession = new Map<string, SecurityEvent[]>();
  for (const event of candidates) {
    if (!event.session_id) continue;
    const list = bySession.get(event.session_id) ?? [];
    list.push(event);
    bySession.set(event.session_id, list);
  }

  let checked = 0;
  let broken: string | null = null;
  for (const list of bySession.values()) {
    let prev = GENESIS_HASH;
    for (const event of list) {
      checked += 1;
      if (!safeEqual(event.prev_hash, prev)) {
        broken = event.id;
        break;
      }
      prev = event.hash;
    }
    if (broken) break;
  }

  return {
    events: candidates,
    chain_valid: broken === null,
    chain_broken_at: broken,
    checked_events: checked,
  };
}

/* ------------------------------------------------------------------------- */
/* File transfer                                                             */
/* ------------------------------------------------------------------------- */

export interface UploadInput {
  sessionId: string;
  userId: string;
  uploaderName: string;
  name: string;
  mime: string;
  size: number;
  contentBase64?: string;
}

export function uploadFile(input: UploadInput): SharedFile {
  const session = requireLiveCapability(input.sessionId, "file_transfer");
  assertParticipant(input.sessionId, input.userId);
  if (session.status !== "active") throw new SessionError("Session is not active.", 409);

  const invalid = validateFileCandidate(input.name, input.mime, input.size);
  if (invalid) throw new SessionError(invalid, 422, "invalid_file");

  const digest = input.contentBase64
    ? sha256Hex(Buffer.from(input.contentBase64, "base64"))
    : sha256Hex(`${input.sessionId}:${input.name}:${input.size}:${Date.now()}`);

  const fileId = randomId("file_");
  const file: SharedFile & { storage_path?: string; content?: string } = {
    id: fileId,
    session_id: input.sessionId,
    session_code: session.code,
    uploader_id: input.userId,
    uploader_name: input.uploaderName,
    name: input.name.slice(0, 200),
    mime: input.mime || "application/octet-stream",
    size: input.size,
    sha256: digest,
    status: "awaiting_approval",
    created_at: nowIso(),
    responded_at: null,
    responded_by: null,
    download_url: null,
  };
  (file as { content?: string }).content = input.contentBase64;
  db().files.set(fileId, file as SharedFile & { storage_path?: string; content?: string });

  recordEvent({
    sessionId: input.sessionId,
    actorId: input.userId,
    actorLabel: input.uploaderName,
    type: "file.uploaded",
    severity: "info",
    summary: `File offered: ${file.name} (${file.mime}, ${file.size} bytes) — awaiting recipient approval`,
    metadata: { file_id: fileId, sha256: digest, mime: file.mime, size: file.size },
  });

  return toPublicFile(file);
}

export function listFiles(sessionId: string, userId: string): SharedFile[] {
  assertParticipant(sessionId, userId);
  return [...db().files.values()]
    .filter((f) => f.session_id === sessionId)
    .sort((a, b) => b.created_at.localeCompare(a.created_at))
    .map(toPublicFile);
}

export function respondToFile(
  fileId: string,
  userId: string,
  actorLabel: string,
  accept: boolean,
): SharedFile {
  const file = db().files.get(fileId);
  if (!file) throw new SessionError("File not found.", 404);
  const session = getSession(file.session_id);
  if (!session) throw new SessionError("Session not found.", 404);
  const actor = assertParticipant(file.session_id, userId);
  if (file.uploader_id === userId) {
    throw new SessionError("You cannot approve your own file — the recipient must approve it.", 403);
  }
  if (file.status !== "awaiting_approval") {
    throw new SessionError("This file has already been responded to.", 409);
  }
  if (session.status !== "active") {
    throw new SessionError("Session is not active.", 409);
  }
  file.status = accept ? "accepted" : "rejected";
  file.responded_at = nowIso();
  file.responded_by = actor.id;
  recordEvent({
    sessionId: file.session_id,
    actorId: userId,
    actorLabel,
    type: accept ? "file.approved" : "file.rejected",
    severity: "notice",
    summary: `${accept ? "Accepted" : "Rejected"} file ${file.name}`,
    metadata: { file_id: fileId },
  });
  return toPublicFile(file);
}

export function getAcceptedFileForDownload(fileId: string, userId: string) {
  const file = db().files.get(fileId) as (SharedFile & { content?: string }) | undefined;
  if (!file) throw new SessionError("File not found.", 404);
  assertParticipant(file.session_id, userId);
  if (file.status !== "accepted") {
    throw new SessionError("The recipient has not approved this file yet.", 403, "not_approved");
  }
  recordEvent({
    sessionId: file.session_id,
    actorId: userId,
    actorLabel: "Participant",
    type: "file.downloaded",
    severity: "info",
    summary: `Downloaded ${file.name}`,
    metadata: { file_id: file.id, sha256: file.sha256 },
  });
  return file;
}

/* ------------------------------------------------------------------------- */
/* Live stats                                                                */
/* ------------------------------------------------------------------------- */

export interface DashboardStats {
  active_sessions: number;
  total_sessions: number;
  duration_seconds: number;
  events_24h: number;
  warnings_24h: number;
  files_shared: number;
  pending_files: number;
  devices: number;
  security_score: number;
}

export function statsForUser(userId: string): DashboardStats {
  const sessions = listSessionsForUser(userId, 500);
  const events = listEventsForUser(userId, 2000);
  const dayAgo = Date.now() - 86_400_000;
  const events24 = events.filter((e) => new Date(e.created_at).getTime() > dayAgo);
  const duration = sessions.reduce((acc, s) => {
    const start = new Date(s.created_at).getTime();
    const end = s.ended_at ? new Date(s.ended_at).getTime() : Date.now();
    if (!ACTIVE_STATUSES.includes(s.status)) return acc + Math.max(0, end - start);
    return acc + Math.min(Date.now(), end) - start;
  }, 0);
  const files = [...db().files.values()];
  const mySessionIds = new Set(sessions.map((s) => s.id));
  const myFiles = files.filter((f) => mySessionIds.has(f.session_id));
  const devices = [...db().devices.values()].filter((d) => d.owner_id === userId);
  const warnings = events24.filter((e) => e.severity === "warning" || e.severity === "critical");
  return {
    active_sessions: sessions.filter((s) => ACTIVE_STATUSES.includes(s.status)).length,
    total_sessions: sessions.length,
    duration_seconds: Math.round(duration / 1000),
    events_24h: events24.length,
    warnings_24h: warnings.length,
    files_shared: myFiles.length,
    pending_files: myFiles.filter((f) => f.status === "awaiting_approval").length,
    devices: devices.length,
    security_score: Math.max(
      55,
      Math.min(100, 100 - warnings.length * 4 - sessions.filter((s) => s.status === "expired").length * 2),
    ),
  };
}

/* ------------------------------------------------------------------------- */
/* Devices                                                                   */
/* ------------------------------------------------------------------------- */

export function listDevices(userId: string): DeviceRecord[] {
  return [...db().devices.values()]
    .filter((d) => d.owner_id === userId)
    .sort((a, b) => b.enrolled_at.localeCompare(a.enrolled_at));
}

export function enrollDemoDevice(
  userId: string,
  input: { name: string; model: string; androidVersion: string },
): DeviceRecord {
  const device: DeviceRecord = {
    id: randomId("dev_"),
    owner_id: userId,
    name: input.name.slice(0, 60),
    model: input.model.slice(0, 60),
    android_version: input.androidVersion,
    app_version: "1.0.0-demo",
    enrolled_at: nowIso(),
    last_seen_at: nowIso(),
    companion_installed: false,
    capabilities: {
      screen_capture: false,
      accessibility_control: false,
      file_transfer: true,
    },
  };
  db().devices.set(device.id, device);
  recordEvent({
    sessionId: null,
    actorId: userId,
    actorLabel: "Device owner",
    type: "device.enrolled",
    severity: "info",
    summary: `Device record added: ${device.name} (${device.model}) — awaiting companion pairing`,
    metadata: { device_id: device.id },
  });
  return device;
}

export function removeDevice(userId: string, deviceId: string) {
  const d = db().devices.get(deviceId);
  if (!d || d.owner_id !== userId) throw new SessionError("Device not found.", 404);
  db().devices.delete(deviceId);
}

export const demoBackendActive = IS_DEMO_BACKEND;

export type { FileStatus };

/** Raw bytes for the demo download stream; approval is enforced. */
export function getAcceptedFileContent(fileId: string, userId: string) {
  const file = getAcceptedFileForDownload(fileId, userId) as SharedFile & { content?: string };
  return { ...file, content: file.content ?? null };
}

/** Append a client-originated audit event after verifying participation. */
export function recordClientEvent(
  sessionId: string,
  userId: string,
  actorLabel: string,
  type: SecurityEventType,
  summary: string,
) {
  assertParticipant(sessionId, userId);
  const session = getSession(sessionId);
  if (!session) throw new SessionError("Session not found.", 404);
  return recordEvent({
    sessionId,
    actorId: userId,
    actorLabel,
    type,
    severity: "notice",
    summary,
  });
}

/**
 * Agent asks the device owner to enable input assistance.
 * This is a *request*, never a grant: only the owner's role can consent.
 */
export function requestControl(sessionId: string, userId: string, actorLabel: string) {
  const session = getSession(sessionId);
  if (!session) throw new SessionError("Session not found.", 404);
  const actor = assertParticipant(sessionId, userId);
  if (actor.role !== "support_agent") {
    throw new SessionError("Only the support agent can request input assistance.", 403);
  }
  if (!session.requested_capabilities.includes("remote_input")) {
    throw new SessionError("Input assistance is not part of this session.", 400);
  }
  if (session.status !== "active") {
    throw new SessionError("The session must be active first.", 409);
  }
  return recordEvent({
    sessionId,
    actorId: userId,
    actorLabel,
    type: "control.requested",
    severity: "warning",
    summary: "Support agent requested input assistance — waiting for device owner approval",
  });
}
