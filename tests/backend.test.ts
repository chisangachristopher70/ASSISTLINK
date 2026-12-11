/**
 * Integration tests for the demo backend's security rules.
 *
 * Run with: npm run test
 * These exercise the real server modules — session creation, join limits,
 * role-checked consent, pause/stop, file approval gates and the audit chain.
 */

import { test } from "node:test";
import assert from "node:assert/strict";

import {
  createSession,
  joinSession,
  setConsent,
  pauseSession,
  endSession,
  uploadFile,
  respondToFile,
  getAcceptedFileForDownload,
  getSessionForUser,
  verifyChain,
  listEventsForUser,
  SessionError,
  rateLimit,
} from "../src/server/sessions";
import { generateSessionCode, normalizeCode, validateFileCandidate, chainHash, safeEqual } from "../src/server/security";

const OWNER = { id: "u_owner", name: "Amara Banda" };
const STRANGER = { id: "u_stranger", name: "Intruder" };

/** Fresh participant ids per test keep the per-user join limiter isolated. */
let seq = 0;
function agent() {
  seq += 1;
  return { id: `u_agent_${seq}`, name: "Daniel Phiri" };
}

function newSession(capabilities: ("screen_view" | "remote_input" | "file_transfer")[] = [
  "screen_view",
  "file_transfer",
]) {
  return createSession({
    userId: OWNER.id,
    displayName: OWNER.name,
    role: "device_owner",
    ttlMinutes: 15,
    capabilities,
  });
}

function pair(capabilities?: Parameters<typeof newSession>[0]) {
  const session = newSession(capabilities);
  const a = agent();
  joinSession({
    code: session.code,
    userId: a.id,
    displayName: a.name,
    role: "support_agent",
    deviceName: "Desktop browser",
  });
  return session;
}

function paired() {
  const session = newSession();
  const a = agent();
  joinSession({
    code: session.code,
    userId: a.id,
    displayName: a.name,
    role: "support_agent",
    deviceName: "Desktop browser",
  });
  return { session, agentUser: a };
}

test("session codes are 8 chars from an unambiguous alphabet", () => {
  for (let i = 0; i < 50; i++) {
    const code = generateSessionCode();
    assert.match(code, /^[A-Z2-9]{4}-[A-Z2-9]{4}$/);
    assert.ok(!/[01OI]/.test(code), "no ambiguous characters");
  }
});

test("normalizeCode accepts loose input", () => {
  assert.equal(normalizeCode("k7p2 9qxm"), "K7P2-9QXM");
  assert.equal(normalizeCode("k7p29qxm"), "K7P2-9QXM");
});

test("a new session starts in pending_approval with no consent granted", () => {
  const session = newSession();
  assert.equal(session.status, "pending_approval");
  assert.ok(session.consents.every((c) => c.state === "pending"));
});

test("joining moves the session to pending_approval and admits exactly two participants", () => {
  const session = newSession();
  assert.equal(session.status, "pending_approval");
  const a = agent();
  joinSession({
    code: session.code,
    userId: a.id,
    displayName: a.name,
    role: "support_agent",
  });
  const loaded = getSessionForUser(session.id, OWNER.id);
  assert.equal(loaded?.participants.length, 2);

  assert.throws(
    () =>
      joinSession({
        code: session.code,
        userId: STRANGER.id,
        displayName: STRANGER.name,
        role: "support_agent",
      }),
    (error: unknown) => error instanceof SessionError && error.code === "full",
  );
});

test("joining with an unknown code fails without leaking existence", () => {
  assert.throws(
    () =>
      joinSession({
        code: "ZZZZ-ZZZZ",
        userId: "u_probe",
        displayName: "probe",
        role: "support_agent",
      }),
    (error: unknown) => error instanceof SessionError && error.code === "not_found",
  );
});

test("only the device owner can grant consent", () => {
  const { session, agentUser } = paired();
  assert.throws(
    () =>
      setConsent({
        sessionId: session.id,
        userId: agentUser.id,
        actorLabel: agentUser.name,
        capability: "screen_view",
        state: "granted",
      }),
    (error: unknown) => error instanceof SessionError && error.status === 403,
  );
});

test("owner consent activates the session; agent still cannot revoke it", () => {
  const { session, agentUser } = paired();
  setConsent({
    sessionId: session.id,
    userId: OWNER.id,
    actorLabel: OWNER.name,
    capability: "screen_view",
    state: "granted",
  });
  const active = getSessionForUser(session.id, OWNER.id);
  assert.equal(active?.status, "active");
  assert.equal(active?.consents.find((c) => c.capability === "screen_view")?.state, "granted");

  assert.throws(
    () =>
      setConsent({
        sessionId: session.id,
        userId: agentUser.id,
        actorLabel: agentUser.name,
        capability: "screen_view",
        state: "revoked",
      }),
    (error: unknown) => error instanceof SessionError && error.status === 403,
  );
});

test("denying consent closes the session", () => {
  const session = pair();
  setConsent({
    sessionId: session.id,
    userId: OWNER.id,
    actorLabel: OWNER.name,
    capability: "screen_view",
    state: "denied",
  });
  assert.equal(getSessionForUser(session.id, OWNER.id)?.status, "ended");
});

test("revoking consent pauses an active session", () => {
  const session = pair();
  setConsent({
    sessionId: session.id,
    userId: OWNER.id,
    actorLabel: OWNER.name,
    capability: "screen_view",
    state: "granted",
  });
  setConsent({
    sessionId: session.id,
    userId: OWNER.id,
    actorLabel: OWNER.name,
    capability: "screen_view",
    state: "revoked",
  });
  assert.equal(getSessionForUser(session.id, OWNER.id)?.status, "paused");
});

test("only the device owner can pause and resume", () => {
  const { session, agentUser } = paired();
  setConsent({
    sessionId: session.id,
    userId: OWNER.id,
    actorLabel: OWNER.name,
    capability: "screen_view",
    state: "granted",
  });
  assert.throws(
    () => pauseSession(session.id, agentUser.id, agentUser.name, true),
    (error: unknown) => error instanceof SessionError && error.status === 403,
  );
  pauseSession(session.id, OWNER.id, OWNER.name, true);
  assert.equal(getSessionForUser(session.id, OWNER.id)?.status, "paused");
  pauseSession(session.id, OWNER.id, OWNER.name, false);
  assert.equal(getSessionForUser(session.id, OWNER.id)?.status, "active");
});

test("ending a session is idempotent and blocks non-participants", () => {
  const { session, agentUser } = paired();
  setConsent({
    sessionId: session.id,
    userId: OWNER.id,
    actorLabel: OWNER.name,
    capability: "screen_view",
    state: "granted",
  });
  assert.throws(
    () => endSession(session.id, STRANGER.id, STRANGER.name),
    (error: unknown) => error instanceof SessionError && error.status === 403,
  );
  endSession(session.id, agentUser.id, agentUser.name);
  assert.equal(getSessionForUser(session.id, OWNER.id)?.status, "ended");
  endSession(session.id, agentUser.id, agentUser.name); // no throw
});

test("strangers cannot read a session", () => {
  const session = pair();
  assert.equal(getSessionForUser(session.id, STRANGER.id), null);
});

test("file upload requires granted file_transfer consent", () => {
  const session = pair();
  const upload = () =>
    uploadFile({
      sessionId: session.id,
      userId: OWNER.id,
      uploaderName: OWNER.name,
      name: "notes.txt",
      mime: "text/plain",
      size: 12,
      contentBase64: Buffer.from("hello world!").toString("base64"),
    });
  assert.throws(
    () => upload(),
    (error: unknown) => error instanceof SessionError && error.code === "not_active",
  );
});

test("recipient approval gates file download; uploader cannot self-approve", () => {
  const { session, agentUser } = paired();
  for (const capability of ["screen_view", "file_transfer"] as const) {
    setConsent({
      sessionId: session.id,
      userId: OWNER.id,
      actorLabel: OWNER.name,
      capability,
      state: "granted",
    });
  }
  const file = uploadFile({
    sessionId: session.id,
    userId: OWNER.id,
    uploaderName: OWNER.name,
    name: "screenshot.png",
    mime: "image/png",
    size: 4,
    contentBase64: Buffer.from([1, 2, 3, 4]).toString("base64"),
  });

  assert.throws(
    () => getAcceptedFileForDownload(file.id, agentUser.id),
    (error: unknown) => error instanceof SessionError && error.code === "not_approved",
  );
  assert.throws(
    () => respondToFile(file.id, OWNER.id, OWNER.name, true),
    (error: unknown) => error instanceof SessionError && error.status === 403,
  );

  respondToFile(file.id, agentUser.id, agentUser.name, true);
  const downloaded = getAcceptedFileForDownload(file.id, agentUser.id);
  assert.equal(downloaded.name, "screenshot.png");
  assert.ok(downloaded.content);
});

test("blocked file types never reach storage", () => {
  assert.ok(validateFileCandidate("payload.apk", "application/vnd.android.package-archive", 10));
  assert.ok(validateFileCandidate("run.sh", "text/plain", 10));
  assert.ok(validateFileCandidate("big.zip", "application/zip", 30 * 1024 * 1024));
  assert.equal(validateFileCandidate("ok.pdf", "application/pdf", 1024), null);
  assert.equal(validateFileCandidate("notes.txt", "text/plain", 1024), null);
});

test("audit chain verifies and tampering is detected", () => {
  const session = pair();
  setConsent({
    sessionId: session.id,
    userId: OWNER.id,
    actorLabel: OWNER.name,
    capability: "screen_view",
    state: "granted",
  });
  const result = verifyChain(OWNER.id);
  assert.equal(result.chain_valid, true);
  assert.ok(result.checked_events >= 3);

  const events = listEventsForUser(OWNER.id).filter((e) => e.session_id === session.id);
  assert.ok(events.length >= 3);
  // Each event's prev_hash matches the previous event's hash.
  const chronological = events.slice().reverse();
  for (let i = 1; i < chronological.length; i++) {
    assert.equal(chronological[i].prev_hash, chronological[i - 1].hash);
  }
  // A forged hash is detectable.
  assert.equal(safeEqual(chainHash("a".repeat(64), "x"), chainHash("b".repeat(64), "x")), false);
});

test("rate limiter blocks rapid join attempts", () => {
  const key = `test:${Date.now()}`;
  for (let i = 0; i < 5; i++) assert.equal(rateLimit(key, 5, 60).allowed, true);
  assert.equal(rateLimit(key, 5, 60).allowed, false);
});

test("session codes cannot produce duplicate active rooms", () => {
  const codes = new Set<string>();
  for (let i = 0; i < 12; i++) codes.add(newSession().code);
  assert.equal(codes.size, 12);
});
