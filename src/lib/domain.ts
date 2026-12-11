/**
 * Shared domain types for AssistLink.
 *
 * These types are used by the web app, the REST layer and mirror the
 * PostgreSQL schema in `supabase/migrations/0001_init.sql`.
 */

export type ParticipantRole = "device_owner" | "support_agent";

export type Platform = "android" | "web" | "ios";

export type SessionStatus =
  | "waiting" // created, nobody else joined yet
  | "pending_approval" // both present, device owner has not approved
  | "active" // approved and running
  | "paused" // device owner paused interaction/streaming
  | "ended"
  | "expired";

export type CapabilityKey = "screen_view" | "remote_input" | "file_transfer";

export type ConsentState =
  | "not_requested"
  | "pending"
  | "granted"
  | "denied"
  | "revoked";

export type ConsentMethod =
  | "web_dialog"
  | "android_media_projection"
  | "android_accessibility_settings"
  | "android_notification_action";

export interface ConsentGrant {
  capability: CapabilityKey;
  state: ConsentState;
  method: ConsentMethod | null;
  granted_at: string | null;
  granted_by: string | null;
  note?: string | null;
}

export interface Participant {
  id: string;
  session_id: string;
  user_id: string;
  role: ParticipantRole;
  display_name: string;
  device_name: string;
  platform: Platform;
  android_version: string | null;
  app_version: string | null;
  joined_at: string;
  last_seen_at: string;
  /** Derived server-side from `last_seen_at`. */
  presence: "online" | "stale" | "offline";
}

export interface RemoteSession {
  id: string;
  code: string;
  status: SessionStatus;
  created_by: string;
  creator_role: ParticipantRole;
  created_at: string;
  expires_at: string;
  ended_at: string | null;
  end_reason: string | null;
  ttl_minutes: number;
  requested_capabilities: CapabilityKey[];
  consents: ConsentGrant[];
  /** True when this session was created by the in-memory demo backend. */
  demo: boolean;
}

export interface SessionWithParticipants extends RemoteSession {
  participants: Participant[];
  viewer_count?: number;
}

export type SecurityEventType =
  | "session.created"
  | "session.joined"
  | "session.approved"
  | "session.denied"
  | "session.paused"
  | "session.resumed"
  | "session.ended"
  | "session.expired"
  | "session.idle_disconnect"
  | "session.join_failed"
  | "consent.requested"
  | "consent.granted"
  | "consent.revoked"
  | "screen.share_started"
  | "screen.share_stopped"
  | "control.requested"
  | "control.enabled"
  | "control.disabled"
  | "file.uploaded"
  | "file.approved"
  | "file.rejected"
  | "file.downloaded"
  | "auth.sign_in"
  | "auth.sign_out"
  | "auth.denied"
  | "device.enrolled"
  | "security.code_rated_limited";

export type EventSeverity = "info" | "notice" | "warning" | "critical";

export interface SecurityEvent {
  id: string;
  session_id: string | null;
  session_code: string | null;
  actor_id: string | null;
  actor_label: string;
  type: SecurityEventType;
  severity: EventSeverity;
  summary: string;
  metadata: Record<string, unknown>;
  created_at: string;
  /** Tamper-evident hash chain. */
  prev_hash: string;
  hash: string;
}

export type FileStatus = "awaiting_approval" | "accepted" | "rejected";

export interface SharedFile {
  id: string;
  session_id: string;
  session_code: string;
  uploader_id: string;
  uploader_name: string;
  name: string;
  mime: string;
  size: number;
  sha256: string;
  status: FileStatus;
  created_at: string;
  responded_at: string | null;
  responded_by: string | null;
  /** Never present for files awaiting approval. */
  download_url?: string | null;
}

export interface DeviceRecord {
  id: string;
  owner_id: string;
  name: string;
  model: string;
  android_version: string;
  app_version: string;
  enrolled_at: string;
  last_seen_at: string;
  companion_installed: boolean;
  capabilities: {
    screen_capture: boolean;
    accessibility_control: boolean;
    file_transfer: boolean;
  };
}

export interface AppUser {
  id: string;
  email: string;
  name: string;
  demo: boolean;
}

export interface AuditPage {
  events: SecurityEvent[];
  chain_valid: boolean;
  chain_broken_at: string | null;
  checked_events: number;
}

export const CAPABILITY_LABELS: Record<CapabilityKey, string> = {
  screen_view: "Screen viewing",
  remote_input: "Input assistance",
  file_transfer: "File transfer",
};

export const STATUS_LABELS: Record<SessionStatus, string> = {
  waiting: "Waiting for participant",
  pending_approval: "Awaiting consent",
  active: "Active",
  paused: "Paused",
  ended: "Ended",
  expired: "Expired",
};

export const ACTIVE_STATUSES: SessionStatus[] = [
  "waiting",
  "pending_approval",
  "active",
  "paused",
];
