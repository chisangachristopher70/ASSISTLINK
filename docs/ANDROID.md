# Android companion

Location: `android/`. Kotlin + Jetpack Compose, minSdk 26 (Android 8.0), targetSdk 34.

## Build

```bash
cd android
# Requires Android SDK 35 and JDK 17
./gradlew :app:assembleDebug
adb install -r app/build/outputs/apk/debug/app-debug.apk
```

For a device on your LAN pointed at a local dev server, the debug build already uses
`ASSISTLINK_BASE_URL = http://10.0.2.2:3000` (emulator) — change it in
`app/build.gradle.kts` for a physical device.

> No Android SDK or JDK is installed in the environment where this repository was assembled, so
> the Gradle build has not been executed here. The source is complete and self-consistent; run the
> build on a machine with the SDK before shipping an APK. Say so in any demo.

## Permission flow

| Step | Who acts | Mechanism | Can AssistLink bypass it? |
|---|---|---|---|
| 1. Pair device | Owner, web console | One-time bearer token copied in | No — token required |
| 2. Join session | Owner, companion | 8-char code; server verifies role | No — role checked server-side |
| 3. Enable accessibility | Owner, Android Settings | `ACTION_ACCESSIBILITY_SETTINGS` | **No** — system-only |
| 4. Approve screen share | Owner, Android dialog | `createScreenCaptureIntent()` | **No** — fresh consent per share |
| 5. Approve input per session | Owner, in-app toggle | Consent ledger + server grant | No — two independent gates |
| 6. Notification permission | Owner, Android dialog | `POST_NOTIFICATIONS` (13+) | No |

## Capture service invariants

`ScreenCaptureService` (`capture/ScreenCaptureService.kt`):

- Calls `startForeground()` with `FOREGROUND_SERVICE_TYPE_MEDIA_PROJECTION` **before**
  `getMediaProjection()`; Android 10+ requires this order.
- Registers a `MediaProjection.Callback`; missing it throws on Android 14.
- Posts an ongoing notification with a **Stop sharing** action (`StopSharingReceiver`).
- Releases the `VirtualDisplay` and revokes the projection on every exit path, including
  `onDestroy`.
- The system's own "Stop sharing" chip triggers the same callback, so revocation is detected even
  if the app UI is in the background.

`ScreenVideoCapturer` (`capture/ScreenVideoCapturer.kt`) feeds the projection surface into the
WebRTC `VideoCapturer` interface used by the signalling client.

## AccessibilityService invariants

`input/AssistAccessibilityService.kt` + `res/xml/accessibility_service_config.xml`:

- Requests `canPerformGestures` and `canRetrieveWindowContent` only. No
  `flagRequestFilterKeyEvents`, no web-accessibility extras, no screenshot capability.
- `dispatch()` refuses when: consent is missing, the session is paused, the keyguard is showing,
  or the action is not `tap`/`swipe`/`scroll`.
- Coordinates are normalised 0..1 and clamped to the display; gesture duration is capped at 2 s.
- `onUnbind` revokes input consent immediately, so disabling the service in Settings kills input.
- The Settings description (`strings.xml → accessibility_service_description`) states plainly what
  it can and cannot do, because Android shows it verbatim.

## Device matrix (tested vs expected)

| Android | Capture | Input | Notes |
|---|---|---|---|
| 8.0–8.1 (26–27) | expected | expected | FGS types not required but supported |
| 9 (28) | expected | expected | `GestureDescription` available |
| 10–11 (29–30) | expected | expected | Foreground service type + visible notification |
| 12–13 (31–33) | expected | expected | Notification permission prompt |
| 14–15 (34–35) | expected | expected | Mandatory `MediaProjection.Callback`; strict FGS |

"Expected" means the API path exists and the gating logic is implemented. Physical-device
validation across manufacturers (MIUI, One UI, OxygenOS background restrictions) is outstanding
work under Milestone 2.

## Hard limits to state in any demo

1. `FLAG_SECURE` windows capture as blank — banking apps, password managers, DRM video.
2. A locked device cannot be viewed or controlled.
3. Permission dialogs can only be accepted by the person holding the phone.
4. Uninstalling or revoking permissions ends all capability immediately.
5. Input precision depends on the OEM's accessibility implementation; some report approximate
   bounds on Android 12+.
