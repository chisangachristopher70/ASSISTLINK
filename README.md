# AssistLink

**Consent-first, Android-to-Android remote support.**

AssistLink pairs a temporary session code with a live support console so one person can help
another with their phone — screen viewing, guided input and file exchange — while the device
owner approves every capability, sees a permanent indicator, and can disconnect at any moment.

The product's central design rule: **never simulate a capability Android does not grant.** Every
feature is labelled as implemented, partially implemented, or requiring the native companion app.

---

## What is in this repository

```
├── src/                     Next.js 16 web application (App Router, TypeScript, Tailwind v4)
│   ├── app/
│   │   ├── (marketing)/     Landing, how-it-works, companion guide, security, legal
│   │   ├── (app)/           Authenticated console: dashboard, sessions, devices, audit
│   │   ├── api/             Route handlers (signalling, files, TURN, companion endpoints)
│   │   └── actions/         Server Actions (auth, session lifecycle, pairing)
│   ├── components/          Design system + session room, consent, file and audit UI
│   ├── lib/                 Domain types, WebRTC wrapper, Supabase clients, platform facts
│   └── server/              Auth, session service, security primitives, data facade
├── supabase/migrations/     PostgreSQL schema, RLS, RPCs, storage + realtime policies
├── android/                 Kotlin companion app (MediaProjection, AccessibilityService)
├── tests/                   Node test-runner suite for the security rules
├── pentest/                 PTK — zero-dependency pentest toolkit for Termux (Milestone 5)
├── .github/workflows/       CI: web checks + Android build/test; APK builder workflow
└── docs/                    Architecture, deployment, Android guide, security model
```

## Quick start

```bash
npm install
npm run dev          # http://localhost:3000
npm run test         # 28 tests: session/consent/audit rules + cookie & redirect guards
npm run typecheck
npm run lint
npm run build
```

With no environment variables the app runs the **demo backend**: an in-memory implementation of
the same session/consent/audit rules, clearly labelled in the UI. Screen sharing in that mode is
real browser WebRTC (`getDisplayMedia`); Android MediaProjection and AccessibilityService are
*not* simulated.

To run against Supabase, copy `.env.example` to `.env.local` and follow
[`docs/DEPLOYMENT.md`](docs/DEPLOYMENT.md).

## Feature status — read this before demoing

| Capability | Status | Where it runs |
|---|---|---|
| Account creation, sign-in (magic link / password) | **Implemented** | Web |
| Temporary session codes (10–120 min, auto-expiry) | **Implemented** | Web |
| Two-participant rooms with identity display | **Implemented** | Web |
| Per-capability consent, pause, revoke, deny | **Implemented** | Web + companion |
| Security event log with SHA-256 hash chain | **Implemented** | Web (append-only table) |
| File transfer with recipient approval, type/size validation | **Implemented** | Web (Supabase Storage) |
| Browser screen share demonstration | **Implemented** — real WebRTC | Web |
| Android MediaProjection capture pipeline | **Implemented** (Kotlin service + WebRTC capturer) — requires companion app + device | Android |
| AccessibilityService gesture dispatch | **Implemented** (on-device gating) — requires owner to enable the service | Android |
| Gesture mapping UI on the agent side | **Partial** — protocol + endpoint; tap overlay is Milestone 4 work | Web |
| Production TURN infrastructure | **Configurable** — code path ships; you supply credentials | Infra |
| Third-party penetration test | **Not started** (Milestone 5) — assessment toolkit ready in [`pentest/`](pentest/README.md) | — |

## Milestones

1. **Web application, auth & session management** — delivered.
2. **Android companion & consent-based capture** — in progress (project, manifest, services, UI present; release build and device matrix testing pending).
3. **Secure WebRTC screen streaming** — in progress (signalling + peer wrapper + browser demo complete; companion capture wired to the same contract).
4. **Android-supported remote interaction** — in progress (AccessibilityService with all gates; agent-side gesture surface partially complete).
5. **File transfer, auditing & hardening** — in progress (shipped; pen-test outstanding).

See `/how-it-works` in the running app for the same table with per-item detail.

## Documentation

- [`docs/ARCHITECTURE.md`](docs/ARCHITECTURE.md) — components, data model, signalling protocol
- [`docs/SECURITY.md`](docs/SECURITY.md) — threat model, controls, non-goals, disclosure
- [`docs/DEPLOYMENT.md`](docs/DEPLOYMENT.md) — Supabase + Vercel + TURN setup, RLS verification
- [`docs/ANDROID.md`](docs/ANDROID.md) — companion build, permission flow, device matrix
- [`pentest/README.md`](pentest/README.md) — PTK: Termux pentest toolkit (recon, web checks, reporting)

## What AssistLink will not do

It does not suppress the Android screen-capture dialog, enable accessibility services on a user's
behalf, capture `FLAG_SECURE` apps, operate a locked device, or inject input through any channel
other than a user-enabled AccessibilityService. Those are not roadmap gaps; they are the product's
boundary.
