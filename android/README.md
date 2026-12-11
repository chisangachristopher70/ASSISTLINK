# AssistLink Android companion

Kotlin app implementing consent-based screen capture (MediaProjection) and
input assistance (AccessibilityService) for AssistLink.

See `../docs/ANDROID.md` for the build, permission flow and device matrix.

```bash
./gradlew :app:assembleDebug
adb install -r app/build/outputs/apk/debug/app-debug.apk
```

Requires Android SDK 35 and JDK 17. No APK is committed to this repository.
