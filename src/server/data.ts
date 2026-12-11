import "server-only";
import type {
  AuditPage,
  CapabilityKey,
  DeviceRecord,
  ParticipantRole,
  RemoteSession,
  SecurityEvent,
  SessionWithParticipants,
  SharedFile,
} from "@/lib/domain";
import { backendKind } from "./store";
import * as memory from "./sessions";
import { SessionError } from "./sessions";
import * as sb from "./supabase-store";
import type { AuthContext } from "./auth";

/**
 * Backend facade. The UI never branches on backend kind; this module does.
 */

export type Backend = "supabase" | "memory";

export interface CreateSessionArgs {
  displayName: string;
  role: ParticipantRole;
  ttlMinutes: number;
  capabilities: CapabilityKey[];
  deviceName?: string;
}

function kind(): Backend {
  return backendKind();
}

export async function createSession(auth: AuthContext, input: CreateSessionArgs) {
  if (kind() === "supabase") {
    return sb.createSessionSupabase(auth, input);
  }
  return memory.createSession({
    userId: auth.user.id,
    displayName: input.displayName,
    role: input.role,
    ttlMinutes: input.ttlMinutes,
    capabilities: input.capabilities,
    deviceName: input.deviceName,
  });
}

export async function joinSession(
  auth: AuthContext,
  input: {
    code: string;
    role: ParticipantRole;
    displayName: string;
    deviceName?: string;
    androidVersion?: string | null;
    appVersion?: string | null;
  },
): Promise<{ id: string; code: string }> {
  if (kind() === "supabase") {
    return sb.joinSessionSupabase(auth, input);
  }
  const result = memory.joinSession({
    code: input.code,
    userId: auth.user.id,
    displayName: input.displayName,
    role: input.role,
    deviceName: input.deviceName,
    androidVersion: input.androidVersion,
    appVersion: input.appVersion,
    platform: input.appVersion ? "android" : "web",
  });
  return { id: result.session.id, code: result.session.code };
}

export async function getSession(
  auth: AuthContext,
  id: string,
): Promise<SessionWithParticipants | null> {
  if (kind() === "supabase") return sb.getSessionSupabase(auth, id);
  return memory.getSessionForUser(id, auth.user.id);
}

/**
 * Sessions plus the server clock they were read at. Pages render relative times
 * against this value instead of reading Date.now() during render, which keeps
 * the component tree pure (and makes tests deterministic).
 */
export async function listSessions(
  auth: AuthContext,
): Promise<{ sessions: SessionWithParticipants[]; now: number }> {
  const sessions =
    kind() === "supabase" ? await sb.listSessionsSupabase(auth) : memory.listSessionsForUser(auth.user.id);
  return { sessions, now: Date.now() };
}

export async function setConsent(
  auth: AuthContext,
  input: {
    sessionId: string;
    capability: CapabilityKey;
    state: "granted" | "denied" | "revoked";
    method?: "web_dialog" | "android_media_projection" | "android_accessibility_settings" | "android_notification_action";
  },
) {
  if (kind() === "supabase") {
    await sb.setConsentSupabase(auth, {
      sessionId: input.sessionId,
      userId: auth.user.id,
      actorLabel: auth.user.name,
      capability: input.capability,
      state: input.state,
      method: input.method ?? "web_dialog",
    });
    return sb.getSessionSupabase(auth, input.sessionId);
  }
  memory.setConsent({
    sessionId: input.sessionId,
    userId: auth.user.id,
    actorLabel: auth.user.name,
    capability: input.capability,
    state: input.state,
    method: input.method ?? "web_dialog",
  });
  return memory.getSessionForUser(input.sessionId, auth.user.id);
}

export async function pauseSession(auth: AuthContext, sessionId: string, paused: boolean) {
  if (kind() === "supabase") {
    await sb.pauseSessionSupabase(auth, sessionId, paused);
    return sb.getSessionSupabase(auth, sessionId);
  }
  memory.pauseSession(sessionId, auth.user.id, auth.user.name, paused);
  return memory.getSessionForUser(sessionId, auth.user.id);
}

export async function endSession(auth: AuthContext, sessionId: string, reason?: string) {
  if (kind() === "supabase") {
    await sb.endSessionSupabase(auth, sessionId, reason);
    return;
  }
  memory.endSession(sessionId, auth.user.id, auth.user.name, reason);
}

export async function pingSession(auth: AuthContext, sessionId: string) {
  if (kind() === "supabase") return; // presence handled by Realtime
  memory.touchParticipant(sessionId, auth.user.id);
}

export async function listEvents(
  auth: AuthContext,
): Promise<{ events: SecurityEvent[]; now: number }> {
  const events =
    kind() === "supabase" ? await sb.listEventsSupabase(auth) : memory.listEventsForUser(auth.user.id);
  return { events, now: Date.now() };
}

export async function verifyAudit(auth: AuthContext): Promise<AuditPage> {
  if (kind() === "supabase") return sb.verifyChainSupabase(auth);
  return memory.verifyChain(auth.user.id);
}

export async function dashboardStats(auth: AuthContext) {
  if (kind() === "supabase") return sb.statsSupabase(auth);
  return memory.statsForUser(auth.user.id);
}

export async function listDevices(auth: AuthContext): Promise<DeviceRecord[]> {
  if (kind() === "supabase") return sb.listDevicesSupabase(auth);
  return memory.listDevices(auth.user.id);
}

export async function enrollDevice(
  auth: AuthContext,
  input: { name: string; model: string; androidVersion: string },
): Promise<DeviceRecord> {
  if (kind() === "supabase") return sb.enrollDeviceSupabase(auth, input);
  return memory.enrollDemoDevice(auth.user.id, input);
}

export async function removeDevice(auth: AuthContext, id: string) {
  if (kind() === "supabase") return sb.removeDeviceSupabase(auth, id);
  return memory.removeDevice(auth.user.id, id);
}

export async function uploadFile(
  auth: AuthContext,
  input: {
    sessionId: string;
    name: string;
    mime: string;
    size: number;
    contentBase64?: string;
  },
): Promise<SharedFile> {
  if (kind() === "supabase") {
    return sb.uploadFileSupabase(auth, { ...input, userId: auth.user.id, uploaderName: auth.user.name });
  }
  return memory.uploadFile({
    sessionId: input.sessionId,
    userId: auth.user.id,
    uploaderName: auth.user.name,
    name: input.name,
    mime: input.mime,
    size: input.size,
    contentBase64: input.contentBase64,
  });
}

export async function listFiles(auth: AuthContext, sessionId: string): Promise<SharedFile[]> {
  if (kind() === "supabase") return sb.listFilesSupabase(auth, sessionId);
  return memory.listFiles(sessionId, auth.user.id);
}

export async function respondToFile(auth: AuthContext, fileId: string, accept: boolean) {
  if (kind() === "supabase") return sb.respondToFileSupabase(auth, fileId, accept);
  return memory.respondToFile(fileId, auth.user.id, auth.user.name, accept);
}

export async function downloadTarget(auth: AuthContext, fileId: string): Promise<string> {
  if (kind() === "supabase") return sb.signedDownloadSupabase(auth, fileId);
  // Throws unless the caller is the recipient of an approved file, which is the
  // authorisation gate for the content route below.
  memory.getAcceptedFileForDownload(fileId, auth.user.id);
  return `/api/files/${fileId}/content`;
}

export async function findSessionByCode(auth: AuthContext, code: string): Promise<RemoteSession | null> {
  if (kind() === "supabase") return sb.findSessionByCodeSupabase(auth, code);
  return memory.findByCode(code);
}

export { SessionError } from "./sessions";
export { backendKind } from "./store";

export async function getAcceptedFileContent(auth: AuthContext, fileId: string) {
  if (kind() === "supabase") {
    throw new SessionError("Direct streaming is not available on the Supabase backend.", 400);
  }
  const file = memory.getAcceptedFileContent(fileId, auth.user.id);
  return { name: file.name, mime: file.mime, content: file.content };
}

export async function recordClientEvent(
  auth: AuthContext,
  sessionId: string,
  type: "screen.share_started" | "screen.share_stopped" | "control.requested",
  summary: string,
) {
  if (kind() === "supabase") {
    const client = sb.supabaseForEvents(auth);
    await client.rpc("append_client_event", {
      p_session: sessionId,
      p_type: type,
      p_summary: summary,
    });
    return;
  }
  memory.recordClientEvent(sessionId, auth.user.id, auth.user.name, type, summary);
}

export async function requestControl(auth: AuthContext, sessionId: string, capability: CapabilityKey) {
  void capability;
  if (kind() === "supabase") {
    const client = sb.supabaseForEvents(auth);
    const { error } = await client.rpc("request_control", { p_session: sessionId });
    if (error) throw new SessionError(error.message, 403);
    return;
  }
  memory.requestControl(sessionId, auth.user.id, auth.user.name);
}
