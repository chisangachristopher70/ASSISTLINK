package app.assistlink.companion.input

/**
 * Coordinate translation for remote input assistance.
 *
 * The support console sends normalised coordinates (0..1) because it does not
 * know the phone's resolution. This object is the single place those become
 * display pixels — kept free of Android types so it can be unit tested on the
 * JVM, which is where the "never dispatch out-of-range" rule is verified.
 */
object GestureMath {

    /** Gestures longer than this are clamped; a stuck pointer is a bug. */
    const val MAX_GESTURE_MS = 2_000L

    /** Map a normalised point onto display pixels, clamped to the display. */
    fun clamp(x: Float, y: Float, width: Float, height: Float): Pair<Float, Float> {
        val px = x.coerceIn(0f, 1f) * width
        val py = y.coerceIn(0f, 1f) * height
        return px to py
    }

    /** Gesture duration in milliseconds, inside the supported window. */
    fun clampDuration(millis: Long): Long = millis.coerceIn(1L, MAX_GESTURE_MS)

    /** Gesture kinds the console may dispatch. Anything else is rejected. */
    val SUPPORTED_KINDS = setOf("tap", "swipe", "scroll")

    fun isSupported(kind: String): Boolean = kind in SUPPORTED_KINDS
}
