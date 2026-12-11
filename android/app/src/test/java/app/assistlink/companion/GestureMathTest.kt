package app.assistlink.companion

import app.assistlink.companion.input.GestureMath
import org.junit.Assert.assertEquals
import org.junit.Test

/**
 * Input assistance is the most sensitive capability in the app, so its
 * coordinate and duration rules are pinned by tests that run on the JVM against
 * the shipped [GestureMath] object — not a copy of its logic.
 */
class GestureMathTest {

    @Test
    fun `normalised centre maps to display centre`() {
        val (x, y) = GestureMath.clamp(0.5f, 0.5f, 1080f, 2400f)
        assertEquals(540f, x, 0.01f)
        assertEquals(1200f, y, 0.01f)
    }

    @Test
    fun `negative coordinates clamp to the top-left corner`() {
        val (x, y) = GestureMath.clamp(-3f, -0.2f, 1080f, 2400f)
        assertEquals(0f, x, 0.01f)
        assertEquals(0f, y, 0.01f)
    }

    @Test
    fun `coordinates above one clamp to the bottom-right corner`() {
        val (x, y) = GestureMath.clamp(9f, 4.5f, 1080f, 2400f)
        assertEquals(1080f, x, 0.01f)
        assertEquals(2400f, y, 0.01f)
    }

    @Test
    fun `every clamped point lands inside the display`() {
        val width = 1440f
        val height = 3120f
        for (xn in listOf(-1f, 0f, 0.25f, 0.5f, 0.75f, 1f, 2f)) {
            for (yn in listOf(-1f, 0f, 0.25f, 0.5f, 0.75f, 1f, 2f)) {
                val (x, y) = GestureMath.clamp(xn, yn, width, height)
                assertEquals(true, x in 0f..width)
                assertEquals(true, y in 0f..height)
            }
        }
    }

    @Test
    fun `gesture duration is capped at two seconds and floored at one millisecond`() {
        assertEquals(2_000L, GestureMath.clampDuration(25_000L))
        assertEquals(1L, GestureMath.clampDuration(0L))
        assertEquals(1L, GestureMath.clampDuration(-500L))
        assertEquals(250L, GestureMath.clampDuration(250L))
    }

    @Test
    fun `only the documented gesture kinds are dispatchable`() {
        assertEquals(true, GestureMath.isSupported("tap"))
        assertEquals(true, GestureMath.isSupported("swipe"))
        assertEquals(true, GestureMath.isSupported("scroll"))

        // Deliberately unsupported: these would cross Android's security lines.
        assertEquals(false, GestureMath.isSupported("keyevent"))
        assertEquals(false, GestureMath.isSupported("unlock"))
        assertEquals(false, GestureMath.isSupported("pin"))
        assertEquals(false, GestureMath.isSupported(""))
        assertEquals(3, GestureMath.SUPPORTED_KINDS.size)
    }
}
