# Architecture

## Components

```
┌─────────────────────────┐        ┌──────────────────────────┐
│ Next.js web console     │        │ Kotlin companion (Android)│
│ (agent + owner roles)   │        │ MediaProjection capture   │
│ WebRTC getDisplayMedia  │        │ AccessibilityService input│
└───────────┬─────────────┘        └─────────────┬────────────┘
            │ HTTPS + WSS                        │ HTTPS + WSS
            ▼                                    ▼
┌───────────────────────────────────────────────────────────────┐
│ Next.js route handlers / server actions                       │
│  · HMAC session cookies & companion bearer tokens             │
│  · Session service: create / join / consent / pause / end     │
│  · Security event chain (SHA-256, append-only)                │
│  · File validation + approval gate                            │
└───────────┬───────────────────────────────────────────────────┘
            ▼
┌───────────────────────────────────────────────────────────────┐
│ Supabase                                                      │
│  Auth (email) · Postgres + RLS + security-definer RPCs        │
│  Realtime broadcast (signalling) · Storage (private bucket)   │
└───────────────────────────────────────────────────────────────┘
```

Media never traverses the application server. Screen frames travel peer-to-peer over DTLS-SRTP;
TURN is used only when direct connectivity fails, and credentials are minted per request with a
5-minute expiry.

## Backend abstraction

`src/server/data.ts` is the single facade the UI imports. It dispatches to:

- `src/server/supabase-store.ts` — production. Every query runs with the caller's access token so
  RLS applies. Mutations go through `security definer` RPCs.
- `src/server/sessions.ts` — in-memory demo. Implements the *same* invariants (role-checked
  consent, TTL expiry, capacity of two, append-only chain) so behaviour can be tested without a
  database.

The UI never branches on backend kind; only the facade and a small "demo backend" badge do.

## Data model

| Table | Purpose | Key constraints |
|---|---|---|
| `profiles` | Display identity linked to `auth.users` | self-only RLS |
| `devices` | Enrolled Android companions | unique `(owner_id, name)` |
| `sessions` | Room + TTL + requested capabilities | `code` unique, `ttl_minutes` 5–240 |
| `session_participants` | Membership, role, presence | unique `(session_id, user_id)` |
| `consent_grants` | One row per session/capability | unique `(session_id, capability)` |
| `security_events` | Append-only audit chain | trigger blocks UPDATE/DELETE |
| `shared_files` | File metadata + approval status | size check ≤ 25 MB |

Full DDL: `supabase/migrations/0001_init.sql`.

## Session lifecycle

```
create ──► waiting (agent created) ─┐
   │                                 │
   └──► pending_approval (owner) ────┤
                                     ▼
        join by code ───────► pending_approval
                                     │ owner grants first capability
                                     ▼
                                  active ── pause ──► paused
                                     │  ◄── resume ──┘
                                     │ revoke consent ──► paused
                                     │ deny consent   ──► ended
                                     │ TTL elapsed    ──► expired
                                     └── disconnect   ──► ended
```

Server rules (see `src/server/sessions.ts` and the SQL RPCs):

- Only a participant can read a session; only the device owner role may change consent.
- A session admits at most two participants.
- `requireLiveCapability()` demands `status = active` *and* a granted consent before file upload
  or input delivery.
- Expiry is evaluated on read, so an abandoned session cannot be resumed.

## Signalling protocol

Messages are JSON envelopes:

```ts
type SignalMessage = {
  kind: "offer" | "answer" | "ice" | "bye" | "reaction" | "meta";
  from: string;        // set server-side; client values are ignored
  payload: unknown;    // SDP or ICE candidate
  at: number;
};
```

- **Supabase backend** — `broadcast` on the channel `session:{id}`. RLS on
  `realtime.messages` restricts read/write to participants (see `0003_realtime.sql`).
- **Demo backend** — `GET/POST /api/sessions/[id]/signal` with a cursor; the route verifies
  participation on every request and overwrites `from` with the authenticated user id.

The `ScreenSharePeer` class (src/lib/webrtc.ts) implements perfect negotiation with polite/impolite
roles to handle simultaneous offers.

## File transfer flow

1. Uploader `POST /api/sessions/{id}/files` (multipart, ≤ 25 MB).
2. Server validates extension, MIME and size (`validateFileCandidate`), computes SHA-256, and
   stores the object in the private `session-files` bucket.
3. Row inserted with `status = awaiting_approval`; audit event `file.uploaded`.
4. Recipient `POST /api/files/{id}` with `{ accept: true }`. Uploader cannot self-approve.
5. Download `GET /api/files/{id}` returns a 60-second signed URL (Supabase) or a streaming route
   with `Content-Disposition: attachment`, `nosniff` and a sandbox CSP (demo).

## Rendering model

Next.js 16 with Cache Components enabled. Session reads use `connection()` so the clock-dependent
cookie expiry check never runs during prerendering. Marketing pages are static; authenticated
pages stream behind `<Suspense>` boundaries with static shells.
