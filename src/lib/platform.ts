/**
 * Feature-flag style platform configuration.
 *
 * Everything in AssistLink that can only work with the native Android
 * companion app is gated here so the UI can honestly label it.
 */

export const APP_NAME = "AssistLink";

export const IS_SUPABASE_CONFIGURED = Boolean(
  process.env.NEXT_PUBLIC_SUPABASE_URL &&
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY,
);

/** Device classes AssistLink can screen-share from. */
export const SCREEN_SHARE_REQUIREMENTS = [
  "Android 5.0 (API 21) or newer",
  "AssistLink companion app installed",
  "MediaProjection consent granted for this session",
];

/** What remote input assistance needs. */
export const REMOTE_INPUT_REQUIREMENTS = [
  "Android 9 (API 28) or newer recommended",
  "AssistLink companion app with AccessibilityService enabled",
  "Device owner approves the accessibility service in system settings",
  "Device owner approves input assistance per session",
];

export interface AndroidLimitation {
  id: string;
  title: string;
  detail: string;
  severity: "info" | "limitation" | "blocker";
}

/**
 * Carefully worded, factual limitations. We never imply unrestricted control.
 */
export const ANDROID_LIMITATIONS: AndroidLimitation[] = [
  {
    id: "media-projection-consent",
    title: "Every screen share starts with a system dialog",
    detail:
      "Android's MediaProjection API requires a fresh, on-device consent dialog each time a capture session starts. AssistLink cannot suppress, auto-accept or re-use it. If the dialog is dismissed, the share does not start.",
    severity: "blocker",
  },
  {
    id: "accessibility-user-enablement",
    title: "AccessibilityService is enabled by the person in system settings",
    detail:
      "Input assistance relies on an AccessibilityService the device owner enables in Android Settings. AssistLink explains the purpose, then hands the owner off to the system screen. Android does not allow an app to toggle this silently.",
    severity: "blocker",
  },
  {
    id: "secure-surfaces",
    title: "Protected surfaces cannot be captured",
    detail:
      "When an app sets FLAG_SECURE (banking apps, password managers, some DRM video), Android blanks or blocks the captured surface. AssistLink shows a clear placeholder instead of pretending to see the screen.",
    severity: "limitation",
  },
  {
    id: "gesture-injection",
    title: "Input injection is gesture-level, not silent control",
    detail:
      "Input is delivered through GestureDescription dispatch, which can tap, swipe and scroll. It cannot press hardware buttons, unlock a locked device, accept permission dialogs on the owner's behalf, or interact inside secure surfaces.",
    severity: "limitation",
  },
  {
    id: "android-version-matrix",
    title: "Behaviour varies by Android release",
    detail:
      "Android 5–6 have limited capture options. Android 10+ adds per-capture notification controls and stricter media projection reuse rules. Android 11+ surfaces app-switch blocking. The companion app documents the tested matrix.",
    severity: "info",
  },
  {
    id: "no-cloud-relay-of-control",
    title: "Control never passes through a cloud interpreter",
    detail:
      "Input events are delivered by the companion app's own AccessibilityService after the owner's consent. AssistLink's servers sign and audit sessions but do not hold the permission that injects gestures.",
    severity: "info",
  },
];

/** Milestones shown in the product UI and tracker docs. */
export interface Milestone {
  key: string;
  title: string;
  status: "delivered" | "in_progress" | "planned";
  summary: string;
  items: { label: string; state: "done" | "partial" | "planned" }[];
}

export const MILESTONES: Milestone[] = [
  {
    key: "m1",
    title: "Milestone 1 — Web application, auth & session management",
    status: "delivered",
    summary:
      "Professional web app with Supabase Auth, dashboard, temporary session codes, consent flow, security events and audit trail.",
    items: [
      { label: "Next.js + TypeScript + Tailwind design system", state: "done" },
      { label: "Supabase Auth (magic link) + demo session mode", state: "done" },
      { label: "Temporary session codes with expiry", state: "done" },
      { label: "Mutual participant identity + approval flow", state: "done" },
      { label: "Security event log with hash-chain audit", state: "done" },
    ],
  },
  {
    key: "m2",
    title: "Milestone 2 — Android companion & consent-based capture",
    status: "in_progress",
    summary:
      "Kotlin companion in `android/` implementing enrolment, MediaProjection capture with a mandatory foreground service and revocation UX.",
    items: [
      { label: "Companion app scaffold (Kotlin, Android SDK)", state: "done" },
      { label: "MediaProjection consent + foreground service", state: "done" },
      { label: "Persistent sharing indicator + stop action", state: "done" },
      { label: "Play Store release build & device matrix testing", state: "planned" },
    ],
  },
  {
    key: "m3",
    title: "Milestone 3 — Secure WebRTC screen streaming",
    status: "in_progress",
    summary:
      "Signalling handshake over Supabase Realtime with DTLS-SRTP media. Browser-to-browser demo is live; Android capture pipeline is wired to the same peer contract.",
    items: [
      { label: "Signalling protocol + session-bound channels", state: "done" },
      { label: "WebRTC peer wrapper with ICE/TURN configuration", state: "done" },
      { label: "In-browser screen-share demo (getDisplayMedia)", state: "done" },
      { label: "Companion WebRTC capture from MediaProjection", state: "partial" },
    ],
  },
  {
    key: "m4",
    title: "Milestone 4 — Android-supported remote interaction",
    status: "in_progress",
    summary:
      "AccessibilityService-based gesture delivery with explicit per-session consent, pause and revocation. Documented limits: no secure surfaces, no locked devices.",
    items: [
      { label: "AccessibilityService on-device design + disclosure", state: "done" },
      { label: "Per-session control consent + pause/terminate", state: "done" },
      { label: "Gesture dispatch bridge in companion app", state: "partial" },
      { label: "Device matrix validation (Android 9–15)", state: "planned" },
    ],
  },
  {
    key: "m5",
    title: "Milestone 5 — Secure file transfer, auditing & hardening",
    status: "in_progress",
    summary:
      "Approval-gated file exchange with type/size validation, private Supabase Storage buckets and a tamper-evident security event chain.",
    items: [
      { label: "File transfer with approval gate", state: "done" },
      { label: "Type/size validation + SHA-256 integrity", state: "done" },
      { label: "Private storage bucket policies", state: "done" },
      { label: "Third-party penetration test", state: "planned" },
    ],
  },
];
