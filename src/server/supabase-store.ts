import "server-only";
import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import type {
  AuditPage,
  CapabilityKey,
  ConsentGrant,
  DeviceRecord,
  Participant,
  ParticipantRole,
  Platform,
  RemoteSession,
  SecurityEvent,
  SessionStatus,
  SessionWithParticipants,
  SharedFile,
} from "@/lib/domain";
import { GENESIS_HASH, chainHash, normalizeCode, randomId, safeEqual, sha256Hex, validateFileCandidate, generateSessionCode } from "./security";
import type { AuthContext } from "./auth";
import {
  SessionError,
  rateLimit,
  type DashboardStats,
  type UploadInput,
  type ConsentDecisionInput,
} from "./sessions";

/**
 * Supabase-backed implementation.
 *
 * Every call constructs a client with the caller's access token so RLS runs as
 * that user; the service client is used only for the append-only audit writes
 * and signed storage URLs.
 */

function adminClient(): SupabaseClient {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL!;
  const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY;
  const anon = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!;
  return createClient(url, serviceKey ?? anon, {
    auth: { persistSession: false, autoRefreshToken: false },
  });
}

function userClient(auth: AuthContext): SupabaseClient {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL!;
  const anon = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!;
  return createClient(url, anon, {
    auth: { persistSession: false, autoRefreshToken: false },
    global: auth.accessToken
      ? { headers: { Authorization: `Bearer ${auth.accessToken}` } }
      : undefined,
  });
}

type Row = Record<string, unknown>;

function mapConsent(row: Row): ConsentGrant {
  return {
    capability: row.capability as CapabilityKey,
    state: row.state as ConsentGrant["state"],
    method: (row.method as ConsentGrant["method"]) ?? null,
    granted_at: (row.granted_at as string) ?? null,
    granted_by: (row.granted_by as string) ?? null,
    note: (row.note as string) ?? null,
  };
}

function mapSession(row: Row, consents: Row[]): RemoteSession {
  return {
    id: row.id as string,
    code: row.code as string,
    status: row.status as SessionStatus,
    created_by: row.created_by as string,
    creator_role: row.creator_role as ParticipantRole,
    created_at: row.created_at as string,
    expires_at: row.expires_at as string,
    ended_at: (row.ended_at as string) ?? null,
    end_reason: (row.end_reason as string) ?? null,
    ttl_minutes: row.ttl_minutes as number,
    requested_capabilities: (row.requested_capabilities as CapabilityKey[]) ?? [],
    consents: consents.map(mapConsent),
    demo: false,
  };
}

function mapParticipant(row: Row): Participant {
  const age = (Date.now() - new Date(row.last_seen_at as string).getTime()) / 1000;
  return {
    id: row.id as string,
    session_id: row.session_id as string,
    user_id: row.user_id as string,
    role: row.role as ParticipantRole,
    display_name: row.display_name as string,
    device_name: row.device_name as string,
    platform: row.platform as Platform,
    android_version: (row.android_version as string) ?? null,
    app_version: (row.app_version as string) ?? null,
    joined_at: row.joined_at as string,
    last_seen_at: row.last_seen_at as string,
    presence: age < 45 ? "online" : age < 300 ? "stale" : "offline",
  };
}

function mapEvent(row: Row): SecurityEvent {
  return {
    id: row.id as string,
    session_id: (row.session_id as string) ?? null,
    session_code: (row.session_code as string) ?? null,
    actor_id: (row.actor_id as string) ?? null,
    actor_label: row.actor_label as string,
    type: row.type as SecurityEvent["type"],
    severity: row.severity as SecurityEvent["severity"],
    summary: row.summary as string,
    metadata: (row.metadata as Record<string, unknown>) ?? {},
    created_at: row.created_at as string,
    prev_hash: row.prev_hash as string,
    hash: row.hash as string,
  };
}

async function loadConsents(client: SupabaseClient, sessionIds: string[]) {
  if (sessionIds.length === 0) return new Map<string, Row[]>();
  const { data } = await client
    .from("consent_grants")
    .select("*")
    .in("session_id", sessionIds);
  const map = new Map<string, Row[]>();
  for (const row of data ?? []) {
    const key = row.session_id as string;
    map.set(key, [...(map.get(key) ?? []), row]);
  }
  return map;
}

async function appendEvent(
  sessionId: string | null,
  actorId: string | null,
  actorLabel: string,
  type: string,
  severity: string,
  summary: string,
  metadata: Record<string, unknown> = {},
) {
  const client = adminClient();
  let prev = GENESIS_HASH;
  let code: string | null = null;
  if (sessionId) {
    const { data: last } = await client
      .from("security_events")
      .select("hash")
      .eq("session_id", sessionId)
      .order("created_at", { ascending: false })
      .limit(1)
      .maybeSingle();
    prev = (last?.hash as string) ?? GENESIS_HASH;
    const { data: s } = await client.from("sessions").select("code").eq("id", sessionId).maybeSingle();
    code = (s?.code as string) ?? null;
  }
  const hash = chainHash(prev, [sessionId ?? "global", type, actorId ?? "system", summary, new Date().toISOString()].join("|"));
  await client.from("security_events").insert({
    session_id: sessionId,
    session_code: code,
    actor_id: actorId,
    actor_label: actorLabel,
    type,
    severity,
    summary,
    metadata,
    prev_hash: prev,
    hash,
  });
}

/* ------------------------------------------------------------------------- */

export async function createSessionSupabase(
  auth: AuthContext,
  input: {
    displayName: string;
    role: ParticipantRole;
    ttlMinutes: number;
    capabilities: CapabilityKey[];
    deviceName?: string;
  },
): Promise<RemoteSession> {
  const client = userClient(auth);
  const code = generateSessionCode();
  const { data, error } = await client.rpc("create_session", {
    p_ttl_minutes: input.ttlMinutes,
    p_capabilities: input.capabilities,
    p_role: input.role,
    p_code: code,
    p_actor_label: input.displayName,
    p_device_name: input.deviceName ?? "Web browser",
  });
  if (error) throw new SessionError(error.message, 400, "rpc_failed");
  const created = data as { id: string };
  const session = await getSessionSupabase(auth, created.id);
  if (!session) throw new SessionError("Session creation failed.", 500);
  return session;
}

export async function joinSessionSupabase(
  auth: AuthContext,
  input: {
    code: string;
    role: ParticipantRole;
    displayName: string;
    deviceName?: string;
    platform?: Platform;
    androidVersion?: string | null;
    appVersion?: string | null;
  },
): Promise<{ id: string; code: string }> {
  const limited = rateLimit(`sb-join:${auth.user.id}`, 20, 600);
  if (!limited.allowed) {
    throw new SessionError(`Too many attempts. Try again in ${limited.retryAfterSeconds}s.`, 429);
  }
  const client = userClient(auth);
  const { data, error } = await client.rpc("join_session", {
    p_code: normalizeCode(input.code),
    p_role: input.role,
    p_display_name: input.displayName,
    p_device_name: input.deviceName ?? "Web browser",
    p_platform: input.platform ?? "web",
  });
  if (error) throw new SessionError(error.message.replace(/^.*?:\s*/, ""), 404, "join_failed");
  return data as { id: string; code: string };
}

export async function getSessionSupabase(
  auth: AuthContext,
  id: string,
): Promise<SessionWithParticipants | null> {
  const client = userClient(auth);
  const { data: session } = await client.from("sessions").select("*").eq("id", id).maybeSingle();
  if (!session) return null;
  const [{ data: parts }, consents] = await Promise.all([
    client.from("session_participants").select("*").eq("session_id", id),
    loadConsents(client, [id]),
  ]);
  const participants = (parts ?? []).map(mapParticipant);
  if (!participants.some((p) => p.user_id === auth.user.id)) return null;
  return {
    ...mapSession(session, consents.get(id) ?? []),
    participants,
    viewer_count: participants.length,
  };
}

export async function listSessionsSupabase(
  auth: AuthContext,
  limit = 40,
): Promise<SessionWithParticipants[]> {
  const client = userClient(auth);
  const { data: memberships } = await client
    .from("session_participants")
    .select("session_id")
    .eq("user_id", auth.user.id);
  const ids = (memberships ?? []).map((m) => m.session_id as string);
  if (ids.length === 0) return [];

  const { data: sessions } = await client
    .from("sessions")
    .select("*")
    .in("id", ids)
    .order("created_at", { ascending: false })
    .limit(limit);
  if (!sessions) return [];
  const [{ data: parts }, consents] = await Promise.all([
    client
      .from("session_participants")
      .select("*")
      .in("session_id", sessions.map((s) => s.id as string)),
    loadConsents(client, sessions.map((s) => s.id as string)),
  ]);
  const bySession = new Map<string, Participant[]>();
  for (const row of parts ?? []) {
    const key = row.session_id as string;
    bySession.set(key, [...(bySession.get(key) ?? []), mapParticipant(row)]);
  }
  return sessions.map((s) => ({
    ...mapSession(s, consents.get(s.id as string) ?? []),
    participants: bySession.get(s.id as string) ?? [],
  }));
}

export async function setConsentSupabase(
  auth: AuthContext,
  input: ConsentDecisionInput,
): Promise<void> {
  const client = userClient(auth);
  const { error } = await client.rpc("set_consent", {
    p_session: input.sessionId,
    p_capability: input.capability,
    p_state: input.state === "pending" ? "pending" : input.state,
    p_method: input.method ?? "web_dialog",
    p_actor_label: input.actorLabel,
  });
  if (error) throw new SessionError(error.message, 403, "consent_failed");
}

export async function endSessionSupabase(
  auth: AuthContext,
  sessionId: string,
  reason = "ended_by_participant",
): Promise<void> {
  const client = userClient(auth);
  const { error } = await client.rpc("end_session", { p_session: sessionId, p_reason: reason });
  if (error) throw new SessionError(error.message, 403, "end_failed");
}

export async function pauseSessionSupabase(
  auth: AuthContext,
  sessionId: string,
  paused: boolean,
): Promise<void> {
  const client = userClient(auth);
  // Single atomic RPC: role check + status flip + chained audit event.
  const { error } = await client.rpc("set_session_paused", {
    p_session: sessionId,
    p_paused: paused,
  });
  if (error) throw new SessionError(error.message, 403, "pause_failed");
}

export async function listEventsSupabase(auth: AuthContext, limit = 500): Promise<SecurityEvent[]> {
  const client = userClient(auth);
  const { data } = await client
    .from("security_events")
    .select("*")
    .order("created_at", { ascending: false })
    .limit(limit);
  return (data ?? []).map(mapEvent);
}

export async function verifyChainSupabase(auth: AuthContext): Promise<AuditPage> {
  const events = await listEventsSupabase(auth, 2000);
  const chronological = events.slice().reverse();
  const bySession = new Map<string, SecurityEvent[]>();
  for (const e of chronological) {
    if (!e.session_id) continue;
    bySession.set(e.session_id, [...(bySession.get(e.session_id) ?? []), e]);
  }
  let broken: string | null = null;
  let checked = 0;
  bySession.forEach((list) => {
    let prev = GENESIS_HASH;
    for (const e of list) {
      checked += 1;
      if (!safeEqual(e.prev_hash, prev)) {
        broken = e.id;
        break;
      }
      prev = e.hash;
    }
  });
  return { events, chain_valid: broken === null, chain_broken_at: broken, checked_events: checked };
}

export async function uploadFileSupabase(auth: AuthContext, input: UploadInput): Promise<SharedFile> {
  const invalid = validateFileCandidate(input.name, input.mime, input.size);
  if (invalid) throw new SessionError(invalid, 422, "invalid_file");
  if (!input.contentBase64) throw new SessionError("Missing file content.", 400);
  const bytes = Buffer.from(input.contentBase64, "base64");
  const digest = sha256Hex(bytes);
  const admin = adminClient();
  const fileId = randomId("file_");
  const safeName = input.name.replace(/[^\w.\- ()]/g, "_").slice(0, 120);
  const path = `${input.sessionId}/${fileId}/${safeName}`;
  const { error: storageError } = await admin.storage
    .from("session-files")
    .upload(path, bytes, { contentType: input.mime, upsert: false });
  if (storageError) throw new SessionError(`Upload failed: ${storageError.message}`, 500);

  const client = userClient(auth);
  const { data, error } = await client
    .from("shared_files")
    .insert({
      id: fileId,
      session_id: input.sessionId,
      uploader_id: auth.user.id,
      name: safeName,
      mime: input.mime,
      size_bytes: input.size,
      storage_path: path,
      sha256: digest,
      status: "awaiting_approval",
    })
    .select("*")
    .single();
  if (error) throw new SessionError(error.message, 403);
  await appendEvent(
    input.sessionId,
    auth.user.id,
    auth.user.name,
    "file.uploaded",
    "info",
    `File offered: ${safeName} (${input.mime}, ${input.size} bytes) — awaiting recipient approval`,
    { file_id: fileId, sha256: digest },
  );
  return mapFile(data);
}

function mapFile(row: Row): SharedFile {
  return {
    id: row.id as string,
    session_id: row.session_id as string,
    session_code: (row.session_code as string) ?? "",
    uploader_id: row.uploader_id as string,
    uploader_name: (row.uploader_name as string) ?? "Participant",
    name: row.name as string,
    mime: row.mime as string,
    size: Number(row.size_bytes ?? 0),
    sha256: row.sha256 as string,
    status: row.status as SharedFile["status"],
    created_at: row.created_at as string,
    responded_at: (row.responded_at as string) ?? null,
    responded_by: (row.responded_by as string) ?? null,
    download_url: null,
  };
}

export async function listFilesSupabase(auth: AuthContext, sessionId: string): Promise<SharedFile[]> {
  const client = userClient(auth);
  const { data } = await client
    .from("shared_files")
    .select("*")
    .eq("session_id", sessionId)
    .order("created_at", { ascending: false });
  return (data ?? []).map(mapFile);
}

export async function respondToFileSupabase(
  auth: AuthContext,
  fileId: string,
  accept: boolean,
): Promise<SharedFile> {
  const client = userClient(auth);
  const { data: file } = await client.from("shared_files").select("*").eq("id", fileId).maybeSingle();
  if (!file) throw new SessionError("File not found.", 404);
  if (file.uploader_id === auth.user.id) {
    throw new SessionError("You cannot approve your own file.", 403);
  }
  const { data: updated, error } = await client
    .from("shared_files")
    .update({ status: accept ? "accepted" : "rejected", responded_at: new Date().toISOString(), responded_by: auth.user.id })
    .eq("id", fileId)
    .eq("status", "awaiting_approval")
    .select("*")
    .single();
  if (error) throw new SessionError(error.message, 403);
  return mapFile(updated);
}

export async function signedDownloadSupabase(auth: AuthContext, fileId: string): Promise<string> {
  const client = userClient(auth);
  const { data: file } = await client.from("shared_files").select("*").eq("id", fileId).maybeSingle();
  if (!file) throw new SessionError("File not found.", 404);
  if (file.status !== "accepted") {
    throw new SessionError("The recipient has not approved this file yet.", 403, "not_approved");
  }
  const admin = adminClient();
  const { data, error } = await admin.storage
    .from("session-files")
    .createSignedUrl(file.storage_path as string, 60);
  if (error || !data) throw new SessionError("Could not create download link.", 500);
  await appendEvent(file.session_id as string, auth.user.id, auth.user.name, "file.downloaded", "info", `Downloaded ${file.name}`, {
    file_id: fileId,
  });
  return data.signedUrl;
}

export async function statsSupabase(auth: AuthContext): Promise<DashboardStats> {
  const [sessions, events] = await Promise.all([
    listSessionsSupabase(auth, 500),
    listEventsSupabase(auth, 2000),
  ]);
  const dayAgo = Date.now() - 86_400_000;
  const events24 = events.filter((e) => new Date(e.created_at).getTime() > dayAgo);
  const active = sessions.filter((s) => ["waiting", "pending_approval", "active", "paused"].includes(s.status));
  const duration = sessions.reduce((acc, s) => {
    const start = new Date(s.created_at).getTime();
    const end = s.ended_at ? new Date(s.ended_at).getTime() : Date.now();
    return acc + Math.max(0, end - start);
  }, 0);
  const client = userClient(auth);
  const { data: files } = await client
    .from("shared_files")
    .select("status")
    .in("session_id", sessions.map((s) => s.id));
  const { count } = await client.from("devices").select("id", { count: "exact", head: true });
  return {
    active_sessions: active.length,
    total_sessions: sessions.length,
    duration_seconds: Math.round(duration / 1000),
    events_24h: events24.length,
    warnings_24h: events24.filter((e) => e.severity !== "info" && e.severity !== "notice").length,
    files_shared: files?.length ?? 0,
    pending_files: (files ?? []).filter((f) => f.status === "awaiting_approval").length,
    devices: count ?? 0,
    security_score: 100 - events24.filter((e) => e.severity !== "info" && e.severity !== "notice").length * 3,
  };
}

export async function listDevicesSupabase(auth: AuthContext): Promise<DeviceRecord[]> {
  const client = userClient(auth);
  const { data } = await client.from("devices").select("*").order("enrolled_at", { ascending: false });
  return (data ?? []).map((row) => ({
    id: row.id as string,
    owner_id: row.owner_id as string,
    name: row.name as string,
    model: row.model as string,
    android_version: row.android_version as string,
    app_version: row.app_version as string,
    enrolled_at: row.enrolled_at as string,
    last_seen_at: row.last_seen_at as string,
    companion_installed: Boolean(row.companion_installed),
    capabilities: {
      screen_capture: Boolean(row.screen_capture),
      accessibility_control: Boolean(row.accessibility_control),
      file_transfer: Boolean(row.file_transfer),
    },
  }));
}

export async function enrollDeviceSupabase(
  auth: AuthContext,
  input: { name: string; model: string; androidVersion: string },
): Promise<DeviceRecord> {
  const client = userClient(auth);
  const { data, error } = await client
    .from("devices")
    .insert({
      owner_id: auth.user.id,
      name: input.name,
      model: input.model,
      android_version: input.androidVersion,
      companion_installed: false,
    })
    .select("*")
    .single();
  if (error) throw new SessionError(error.message, 403);
  await appendEvent(null, auth.user.id, auth.user.name, "device.enrolled", "info", `Device record added: ${input.name}`, {
    device_id: data.id,
  });
  return (await listDevicesSupabase(auth)).find((d) => d.id === data.id)!;
}

export async function removeDeviceSupabase(auth: AuthContext, deviceId: string): Promise<void> {
  const client = userClient(auth);
  const { error } = await client.from("devices").delete().eq("id", deviceId);
  if (error) throw new SessionError(error.message, 403);
}

export async function findSessionByCodeSupabase(
  auth: AuthContext,
  code: string,
): Promise<RemoteSession | null> {
  const client = userClient(auth);
  const { data } = await client
    .from("sessions")
    .select("*")
    .eq("code", normalizeCode(code))
    .maybeSingle();
  if (!data) return null;
  const consents = await loadConsents(client, [data.id]);
  return mapSession(data, consents.get(data.id as string) ?? []);
}

export { mapEvent };

/** Exposes the user-scoped client for small RPC helpers above. */
export function supabaseForEvents(auth: AuthContext) {
  return userClient(auth);
}
