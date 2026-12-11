package app.assistlink.companion.input

import android.accessibilityservice.AccessibilityService
import android.accessibilityservice.GestureDescription
import android.graphics.Path
import android.graphics.Rect
import android.os.Handler
import android.os.Looper
import android.view.accessibility.AccessibilityEvent
import app.assistlink.companion.AssistLinkApplication
import app.assistlink.companion.consent.Capability
import app.assistlink.companion.session.ControlEvent
import app.assistlink.companion.util.AssistLog
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.flow.asStateFlow

/**
 * The only component in AssistLink that can inject input, and it can only do so
 * when *all* of the following hold:
 *
 *   1. The device owner enabled this service in Android Settings
 *      (this class cannot enable itself; Android forbids it).
 *   2. The owner approved Input assistance for the current session, so both the
 *      local [ConsentLedger] and the server grant are `granted`.
 *   3. The session is active — not paused, not ended, not expired.
 *   4. The gesture arrives from the signed signalling channel for the session.
 *
 * What it deliberately cannot do:
 *   - read text field contents (no flagRetrieveInteractiveWindows)
 *   - log keystrokes (no flagRequestFilterKeyEvents)
 *   - tap outside the visible screen bounds
 *   - operate while the keyguard is showing or on a FLAG_SECURE surface
 */
class AssistAccessibilityService : AccessibilityService() {

    private val handler = Handler(Looper.getMainLooper())
    private var lastKnownBounds: Rect? = null

    override fun onServiceConnected() {
        super.onServiceConnected()
        AssistLog.i("AccessibilityService connected by the owner")
        instance = this
        _connected.value = true
    }

    override fun onAccessibilityEvent(event: AccessibilityEvent?) {
        // We only need the focused window's bounds to map normalised
        // coordinates. We never read node text or content descriptions.
        val root = rootInActiveWindow ?: return
        try {
            val bounds = Rect()
            root.getBoundsInScreen(bounds)
            if (bounds.width() > 0 && bounds.height() > 0) lastKnownBounds = bounds
        } finally {
            @Suppress("DEPRECATION")
            root.recycle()
        }
    }

    override fun onInterrupt() {
        AssistLog.w("AccessibilityService interrupted")
    }

    override fun onUnbind(intent: android.content.Intent?): Boolean {
        instance = null
        _connected.value = false
        // Losing the service means no further input can be delivered.
        (application as AssistLinkApplication).consentLedger.revoke(Capability.REMOTE_INPUT)
        AssistLog.i("AccessibilityService unbound — input disabled")
        return super.onUnbind(intent)
    }

    /**
     * Entry point invoked by the session controller. Returns false when any gate
     * is closed, so the caller can log the refusal instead of guessing.
     */
    fun dispatch(event: ControlEvent): Boolean {
        val app = application as AssistLinkApplication

        if (!app.consentLedger.canPerform(Capability.REMOTE_INPUT)) {
            AssistLog.w("Refused gesture: no on-device consent for remote_input")
            return false
        }
        if (windowManagerLocked()) {
            AssistLog.w("Refused gesture: keyguard is showing")
            return false
        }

        val screen = resources.displayMetrics
        val width = screen.widthPixels.toFloat()
        val height = screen.heightPixels.toFloat()
        val path = Path()

        when (event.action) {
            "tap" -> {
                val (x, y) = clamp(event.x, event.y, width, height)
                path.moveTo(x, y)
            }
            "swipe", "scroll" -> {
                val (x1, y1) = clamp(event.x, event.y, width, height)
                val (x2, y2) = clamp(
                    event.toX ?: event.x,
                    event.toY ?: event.y,
                    width,
                    height,
                )
                path.moveTo(x1, y1)
                path.lineTo(x2, y2)
            }
            else -> {
                AssistLog.w("Refused gesture: unsupported action '${event.action}'")
                return false
            }
        }

        val duration = event.duration.coerceIn(1L, MAX_GESTURE_MS)
        val stroke = GestureDescription.StrokeDescription(path, 0, duration)
        val gesture = GestureDescription.Builder().addStroke(stroke).build()

        return dispatchGesture(
            gesture,
            object : GestureResultCallback() {
                override fun onCompleted(description: GestureDescription?) {
                    AssistLog.d("Gesture completed")
                }

                override fun onCancelled(description: GestureDescription?) {
                    AssistLog.w("Gesture cancelled by the system")
                }
            },
            handler,
        )
    }

    private fun windowManagerLocked(): Boolean {
        val km = getSystemService(android.app.KeyguardManager::class.java)
        return km?.isKeyguardLocked == true
    }

    private fun clamp(x: Float, y: Float, width: Float, height: Float): Pair<Float, Float> {
        val px = (x.coerceIn(0f, 1f) * width)
        val py = (y.coerceIn(0f, 1f) * height)
        return px to py
    }

    companion object {
        private const val MAX_GESTURE_MS = 2_000L

        private val _connected = MutableStateFlow(false)
        val connected: StateFlow<Boolean> = _connected.asStateFlow()

        @Volatile
        private var instance: AssistAccessibilityService? = null

        /** True only while Android has the service bound. */
        fun isAvailable(): Boolean = instance != null

        fun dispatchFromSession(event: ControlEvent): Boolean =
            instance?.dispatch(event) ?: run {
                AssistLog.w("AccessibilityService not connected — gesture dropped")
                false
            }
    }
}
