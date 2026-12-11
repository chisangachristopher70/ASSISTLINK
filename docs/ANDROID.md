# Android companion

Location: `android/`. Kotlin + Jetpack Compose, minSdk 26 (Android 8.0), targetSdk 34.

## Build

Requires Android SDK 35 and JDK 17.

```bash
cd android
./gradlew :app:assembleDebug -PassistlinkBaseUrl=https://your-app.vercel.app
adb install -r app/build/outputs/apk/debug/app-debug.apk
```

### Choosing the server URL

`ASSISTLINK_BASE_URL` is a build input, not a source edit:

| Build | Command | Resulting base URL |
|---|---|---|
| Emulator vs local dev | `./gradlew :app:assembleDebug` | `http://10.0.2.2:3000` |
| Physical phone vs local dev | `-PassistlinkBaseUrl=http://192.168.1.20:3000` | your LAN address |
| Staging / production | `-PassistlinkBaseUrl=https://your-app.vercel.app` | your deployment |

If no value is supplied for a **release** build, the default is the deliberately invalid
`https://assistlink.invalid` — an unconfigured build fails at runtime rather than silently
contacting a server you do not control.

`SIGNALLING_URL` is derived from the base URL (`https`→`wss`, `http`→`ws`) and can be
overridden separately with `-PassistlinkSignallingUrl`.

### Cleartext HTTP (debug only)

Android 9+ blocks cleartext traffic, so `http://` to a dev machine would fail even with the
right URL. `app/src/debug/res/xml/network_security_config_debug.xml` permits cleartext to
`10.0.2.2`, `localhost` and `127.0.0.1` **for debug builds only**. A physical phone on your LAN
still needs its address added to that file, or use TLS. Release builds inherit the platform
default and refuse cleartext entirely.

### Getting an APK without a local SDK

`.github/workflows/android-apk.yml` builds the APK on GitHub-hosted runners:

```bash
gh workflow run android-apk.yml -f build_type=debug -f base_url=https://your-app.vercel.app
gh run download --name assistlink-companion-apk
```

Pushing a tag matching `android-v*` attaches the APK to a GitHub release. Each build also
publishes `SHA256SUMS.txt` and `BUILD-INFO.txt` recording the commit, build type and target
server.

> **Signing.** CI produces a *debug-signed* APK using an ephemeral debug keystore. It installs
> for testing on a device with "install unknown apps" allowed, but it is **not** suitable for
> distribution and the signature differs on every CI run. Re-sign with your own keystore
> (`apksigner`) before distributing.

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
