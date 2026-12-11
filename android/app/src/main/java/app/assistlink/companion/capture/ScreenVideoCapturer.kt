package app.assistlink.companion.capture

import android.content.Context
import android.hardware.display.DisplayManager
import android.hardware.display.VirtualDisplay
import android.media.projection.MediaProjection
import android.os.Handler
import android.util.DisplayMetrics
import android.view.Surface
import android.view.WindowManager
import org.webrtc.CapturerObserver
import org.webrtc.SurfaceTextureHelper
import org.webrtc.VideoCapturer

/**
 * Bridges Android's MediaProjection into a WebRTC VideoCapturer.
 *
 * The pipeline is:
 *   MediaProjection -> VirtualDisplay -> SurfaceTexture -> OES texture
 *   -> VideoFrame (I420) -> VideoTrack -> PeerConnection
 *
 * Frames are never written to disk and never leave the encrypted peer
 * connection. If the projection is revoked, `stopCapture` releases everything
 * and reports it to the session controller.
 */
class ScreenVideoCapturer(
    private val mediaProjection: MediaProjection,
    private val context: Context,
) : VideoCapturer {

    private var surfaceHelper: SurfaceTextureHelper? = null
    private var projectionSurface: Surface? = null
    private var virtualDisplay: VirtualDisplay? = null
    private var observer: CapturerObserver? = null
    private var started = false
    private var width = 0
    private var height = 0
    private var fps = 15

    private val projectionCallback = object : MediaProjection.Callback() {
        override fun onStop() {
            stopCapture()
        }
    }

    override fun initialize(
        surfaceTextureHelper: SurfaceTextureHelper?,
        applicationContext: Context?,
        capturerObserver: CapturerObserver?,
    ) {
        check(surfaceTextureHelper != null) { "SurfaceTextureHelper is required" }
        surfaceHelper = surfaceTextureHelper
        observer = capturerObserver

        val metrics = DisplayMetrics()
        val wm = context.getSystemService(Context.WINDOW_SERVICE) as WindowManager
        @Suppress("DEPRECATION")
        wm.defaultDisplay.getRealMetrics(metrics)
        width = metrics.widthPixels
        height = metrics.heightPixels
        val density = metrics.densityDpi

        // MediaProjection renders into a *Surface*, but WebRTC consumes the
        // OES texture owned by SurfaceTextureHelper. Wrap the helper's own
        // SurfaceTexture in a Surface and hand that to the virtual display, so
        // the display writes straight into the texture the helper drains.
        surfaceTextureHelper.setTextureSize(width, height)
        surfaceTextureHelper.startListening { frame -> observer?.onFrameCaptured(frame) }
        val surface = Surface(surfaceTextureHelper.surfaceTexture)
        projectionSurface = surface

        virtualDisplay = mediaProjection.createVirtualDisplay(
            "AssistLinkWebRTC",
            width,
            height,
            density,
            DisplayManager.VIRTUAL_DISPLAY_FLAG_PUBLIC,
            surface,
            null,
            Handler(context.mainLooper),
        )
        mediaProjection.registerCallback(projectionCallback, Handler(context.mainLooper))
    }

    override fun startCapture(width: Int, height: Int, frameRate: Int) {
        check(surfaceHelper != null) { "initialize() must be called first" }
        fps = frameRate
        observer?.onCapturerStarted(true)
        started = true
    }

    override fun stopCapture() {
        if (!started) return
        started = false
        observer?.onCapturerStopped()
        virtualDisplay?.release()
        virtualDisplay = null
        projectionSurface?.release()
        projectionSurface = null
        surfaceHelper?.stopListening()
        surfaceHelper = null
        // `stop()` also fires onStop; the callback is idempotent because
        // started is already false by this point.
        runCatching { mediaProjection.unregisterCallback(projectionCallback) }
        runCatching { mediaProjection.stop() }
    }

    override fun changeCaptureFormat(width: Int, height: Int, frameRate: Int) {
        fps = frameRate
    }

    override fun isScreencast(): Boolean = true

    override fun dispose() {
        stopCapture()
    }
}
