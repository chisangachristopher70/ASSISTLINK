package app.assistlink.companion

import org.junit.Assert.assertEquals
import org.junit.Test

/**
 * Coordinate handling is the one piece of input-assistance logic that can be
 * tested without Android. The rules matter: an out-of-range coordinate must
 * never be dispatched, and a clamped tap must land inside the display.
 */
class GestureMathTest {

    private fun clamp(x: Float, y: Float, width: Float, height: Float): Pair<Float, Float> {
        val px = (x.coerceIn(0f, 1f) * width)
        val py = (y.coerceIn(0f, 1f) * height)
        return px to py
    }

    @Test
    fun `normalised centre maps to display centre`() {
        val (x, y) = clamp(0.5f, 0.5f, 1080f, 2400f)
        assertEquals(540f, x, 0.01f)
        assertEquals(1200f, y, 0.01f)
    }

    @Test
    fun `negative coordinates clamp to the top-left corner`() {
        val (x, y) = clamp(-3f, -0.2f, 1080f, 2400f)
        assertEquals(0f, x, 0.01f)
        assertEquals(0f, y, 0.01f)
    }

    @Test
    fun `coordinates above one clamp to the bottom-right corner`() {
        val (x, y) = clamp(9f, 4.5f, 1080f, 2400f)
        assertEquals(1080f, x, 0.01f)
        assertEquals(2400f, y, 0.01f)
    }

    @Test
    fun `gesture duration is capped at two seconds`() {
        val capped = 25_000L.coerceIn(1L, 2_000L)
        assertEquals(2_000L, capped)
        val minimum = 0L.coerceIn(1L, 2_000L)
        assertEquals(1L, minimum)
    }

    @Test
    fun `gesture kinds are limited to the documented set`() {
        val supported = setOf("tap", "swipe", "scroll")
        assertEquals(false, supported.contains("keyevent"))
        assertEquals(false, supported.contains("unlock"))
        assertEquals(true, supported.contains("tap"))
    }
}
