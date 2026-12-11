# Security model

## Assets

1. Screen contents of the device owner.
2. Ability to inject input on that device.
3. Files exchanged inside a session.
4. The audit record itself (dispute evidence).

## Adversaries considered

| Adversary | Capability | Primary countermeasure |
|---|---|---|
| Code guesser | Scans 8-character codes | 10 attempts / 10 min per user, failure events, code retried on collision |
| Malicious agent | Has a valid agent account and a code | Cannot grant consent; server rejects role mismatch; owner sees consent panel |
| Stolen agent token | Bearer token exfiltration | Token is scoped to one account; consent still requires the device owner's role |
| Compromised server | Full database access | On-device consent ledger in the companion; capture requires Android MediaProjection grant |
| Network attacker | TLS interception / relay manipulation | DTLS-SRTP media, TLS + HSTS, origin-bound cookies; signalling messages are server-attributed |
| Curious bystander | Physical access to an unlocked browser | HttpOnly signed cookie, 8-hour expiry, visible session list |
| Tampering with logs | Directly editing event rows | Append-only trigger + SHA-256 chain verified in-app |

## Controls implemented in code

**Authentication.** Supabase Auth (magic link / password). The server issues an HMAC-SHA256 signed
`assistlink_session` cookie (`HttpOnly`, `SameSite=Lax`, `Secure` in production, 8h). Every server
action and route handler calls `requireAuth()`; no page trusts a client claim of identity.

**Authorisation.** RLS on every table. Session reads require membership; participant rows are
readable by co-participants; consent updates go through `set_consent`, which checks
`role = device_owner` server-side. The UI hiding a button is never the enforcement point.

**Session codes.** 8 characters from a 32-symbol alphabet with ambiguous glyphs removed
(≈ 10^12 combinations), unique among active sessions, fixed TTL, single room for at most two
participants. Join failures are logged as `session.join_failed` with the attempted prefix masked.

**Consent.** Stored per `(session, capability)`. State machine: `not_requested → pending →
granted | denied`, with `revoked` reachable from `granted`. Denial terminates the session;
revocation demotes it to `paused`. The companion independently records the grant in
EncryptedSharedPreferences, so a server-side flip alone cannot start capture.

**Transport.** WebRTC media uses DTLS-SRTP encryption and is peer-to-peer. TURN credentials use
the time-limited REST scheme (username = expiry, credential = HMAC-SHA1(secret, username)) so no
long-lived secret is sent to browsers. `POST /api/rtc/turn` requires authentication.

**Files.** Extension blocklist (executables/scripts), MIME allowlist, 25 MB cap enforced on the
client *and* the server, private bucket, recipient approval required before a signed URL is
minted, and SHA-256 recorded on upload and download.

**Audit chain.** Each event stores `prev_hash` and
`hash = SHA-256(prev_hash ‖ session_id ‖ type ‖ actor ‖ summary ‖ created_at)`. A trigger rejects
UPDATE/DELETE. `/audit` re-walks the chain per session and reports the first broken link.

**Teardown.** Disconnect writes `session.ended` and both clients destroy the peer connection.
Server-side expiry is enforced on read plus a scheduled `expire_stale_sessions()` function.

## Explicit non-goals

- **No covert operation.** A foreground notification is mandatory for capture; there is no
  "invisible mode".
- **No permission bypass.** AssistLink never automates Android consent dialogs, never enables its
  own accessibility service, and never asks a user to disable security features.
- **No locked-device access.** The accessibility service checks `KeyguardManager.isKeyguardLocked`
  and refuses gestures.
- **No `FLAG_SECURE` capture.** Blocked by the platform; documented rather than worked around.
- **No server-side input injection.** Gestures are dispatched by the companion's own service.

## Known weaknesses / open work

| Item | Severity | Notes |
|---|---|---|
| Demo backend state is per-instance memory | Low | Evaluation only; do not run in production |
| No third-party penetration test yet | Medium | Milestone 5; treat new deployments accordingly |
| Agent-side gesture overlay incomplete | Low | Protocol and gating exist; coordinate picker is partial |
| No MFA on accounts | Medium | Supabase MFA can be enabled per project; not exposed in UI yet |
| Service-role key usage for signed URLs | Medium | Scoped to server routes; rotate on a schedule |
| Session code brute force across many accounts | Low | Per-user rate limit; add global anomaly alerting |

## Disclosure

Report vulnerabilities to the repository maintainers with reproduction steps and the affected
commit. Do not test against sessions you do not own. Allow 90 days before public disclosure unless
an active exploitation requires earlier notice.

## Hardening pass — December 2026

Controls added after the first security review pass:

| Area | Control | Location |
|---|---|---|
| Cookie integrity | HMAC-SHA256 envelope with `timingSafeEqual`, expiry check before JSON parse | `src/server/cookie-codec.ts` |
| Session lifetime | Two clocks: 8 h cookie envelope + 1 h provider access token; proactive refresh with a 60 s skew | `src/server/token-refresh.ts` |
| Open redirect | `?next=` accepts only same-origin paths; protocol-relative, backslashes, control characters and absolute URLs fall back to `/dashboard` | `src/lib/redirects.ts` |
| File metadata | API never serialises stored bytes; a single `toPublicFile()` projection strips `content`/`storage_path` | `src/server/sessions.ts` |
| Error fidelity | `SessionError.status` is propagated by the file routes instead of collapsing everything to 422/403 | `src/app/api/sessions/[id]/files/route.ts` |
| Event scoping | `/api/sessions/[id]/events` returns only events bound to that session — no account-wide bleed | route handler |
| Audit atomicity | `set_session_paused`, `request_control`, `append_client_event` are `security definer` RPCs that role-check and hash-chain in one transaction | `supabase/migrations/0001_init.sql` |
| Render purity | Wall-clock reads moved into the data layer; components receive `now`, so relative times cannot disagree within one paint | `src/server/data.ts`, `src/lib/use-now.ts` |
| Signalling spoofing | `from` is overwritten server-side from the authenticated session, never trusted from the body | `/api/sessions/[id]/signal` |

### Regression coverage

`tests/cookie.test.ts` asserts cookie forgery, tampering, expiry and malformed input are all
rejected, and that `safeNext()` blocks open-redirect shapes. `tests/backend.test.ts` covers the
consent, file-approval, audit-chain and rate-limit rules.
