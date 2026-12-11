package app.assistlink.companion.capture

import android.app.Notification
import android.app.NotificationChannel
import android.app.NotificationManager
import android.app.PendingIntent
import android.app.Service
import android.content.Context
import android.content.Intent
import android.content.pm.ServiceInfo
import android.hardware.display.DisplayManager
import android.hardware.display.VirtualDisplay
import android.media.projection.MediaProjection
import android.media.projection.MediaProjectionManager
import android.os.Build
import android.os.Handler
import android.os.IBinder
import android.os.Looper
import android.util.DisplayMetrics
import android.view.WindowManager
import androidx.core.app.NotificationCompat
import app.assistlink.companion.AssistLinkApplication
import app.assistlink.companion.R
import app.assistlink.companion.consent.Capability
import app.assistlink.companion.ui.MainActivity
import app.assistlink.companion.util.AssistLog

/**
 * Screen capture via MediaProjection.
 *
 * Design constraints that are not negotiable:
 *
 *  1. A foreground service with `foregroundServiceType="mediaProjection"` is
 *     required before `getMediaProjection()` succeeds on Android 10+. The
 *     notification is user-visible for the whole lifetime of the share.
 *
 *  2. `MediaProjection.Callback.onStop()` MUST be registered. Android 14 throws
 *     if the callback is missing, and it is how we learn the owner revoked the
 *     system-level consent.
 *
 *  3. The owner can stop sharing from three places: this notification, the app
 *     UI, or the system's own "Stop sharing" chip. All three funnel through
 *     [stopSharing].
 *
 *  4. Nothing here suppresses or re-uses a consent dialog. A new share always
 *     needs a fresh `createScreenCaptureIntent()` result.
 */
class ScreenCaptureService : Service() {

    private var mediaProjection: MediaProjection? = null
    private var virtualDisplay: VirtualDisplay? = null
    private val handler = Handler(Looper.getMainLooper())

    private val projectionCallback = object : MediaProjection.Callback() {
        override fun onStop() {
            // Owner revoked from the system UI, or Android tore it down.
            AssistLog.i("MediaProjection stopped by the system/owner")
            cleanUp(stopForeground = true)
        }
    }

    override fun onBind(intent: Intent?): IBinder? = null

    override fun onStartCommand(intent: Intent?, flags: Int, startId: Int): Int {
        if (intent?.action == ACTION_STOP) {
            stopSharing()
            return START_NOT_STICKY
        }

        val resultCode = intent?.getIntExtra(EXTRA_RESULT_CODE, 0) ?: 0
        val resultData: Intent? = if (Build.VERSION.SDK_INT >= 33) {
            intent?.getParcelableExtra(EXTRA_RESULT_DATA, Intent::class.java)
        } else {
            @Suppress("DEPRECATION")
            intent?.getParcelableExtra(EXTRA_RESULT_DATA)
        }

        if (resultCode == 0 || resultData == null) {
            AssistLog.e("Started without a MediaProjection consent result")
            stopSelf()
            return START_NOT_STICKY
        }

        startAsForeground()

        val manager = getSystemService(Context.MEDIA_PROJECTION_SERVICE) as MediaProjectionManager
        val projection = manager.getMediaProjection(resultCode, resultData)
        projection.registerCallback(projectionCallback, handler)
        mediaProjection = projection

        val metrics = screenMetrics()
        virtualDisplay = projection.createVirtualDisplay(
            "AssistLinkCapture",
            metrics.widthPixels,
            metrics.heightPixels,
            metrics.densityDpi,
            DisplayManager.VIRTUAL_DISPLAY_FLAG_AUTO_MIRROR,
            SurfaceBridge.createInputSurface(), // replaced by the WebRTC VideoCapturer
            null,
            handler,
        )

        AssistLog.i("Capture started ${metrics.widthPixels}x${metrics.heightPixels}@${metrics.densityDpi}dpi")

        // The owner action is recorded locally and mirrored to the server.
        (application as AssistLinkApplication).consentLedger.grant(Capability.SCREEN_VIEW)

        return START_NOT_STICKY
    }

    private fun startAsForeground() {
        createChannel()
        val notification = buildNotification()
        if (Build.VERSION.SDK_INT >= 29) {
            startForeground(
                NOTIFICATION_ID,
                notification,
                ServiceInfo.FOREGROUND_SERVICE_TYPE_MEDIA_PROJECTION,
            )
        } else {
            startForeground(NOTIFICATION_ID, notification)
        }
    }

    private fun buildNotification(): Notification {
        val open = PendingIntent.getActivity(
            this,
            0,
            Intent(this, MainActivity::class.java),
            PendingIntent.FLAG_IMMUTABLE or PendingIntent.FLAG_UPDATE_CURRENT,
        )
        val stop = PendingIntent.getBroadcast(
            this,
            1,
            Intent(this, StopSharingReceiver::class.java).setAction(ACTION_STOP),
            PendingIntent.FLAG_IMMUTABLE,
        )

        return NotificationCompat.Builder(this, CHANNEL_ID)
            .setSmallIcon(R.drawable.ic_screen_share)
            .setContentTitle(getString(R.string.capture_notification_title))
            .setContentText(getString(R.string.capture_notification_text))
            .setContentIntent(open)
            .addAction(0, getString(R.string.capture_notification_stop), stop)
            .setOngoing(true)
            .setSilent(true)
            .setCategory(Notification.CATEGORY_SERVICE)
            .setVisibility(NotificationCompat.VISIBILITY_PUBLIC)
            .build()
    }

    private fun createChannel() {
        val manager = getSystemService(NotificationManager::class.java)
        if (manager.getNotificationChannel(CHANNEL_ID) == null) {
            manager.createNotificationChannel(
                NotificationChannel(
                    CHANNEL_ID,
                    getString(R.string.capture_channel_name),
                    NotificationManager.IMPORTANCE_LOW,
                ).apply {
                    description = getString(R.string.capture_channel_description)
                    setShowBadge(false)
                },
            )
        }
    }

    private fun screenMetrics(): DisplayMetrics {
        val wm = getSystemService(Context.WINDOW_SERVICE) as WindowManager
        val metrics = DisplayMetrics()
        @Suppress("DEPRECATION")
        wm.defaultDisplay.getRealMetrics(metrics)
        return metrics
    }

    fun stopSharing() {
        AssistLog.i("Owner stopped sharing")
        // Tearing down the projection invalidates the consent token for good.
        mediaProjection?.stop()
        cleanUp(stopForeground = true)
    }

    private fun cleanUp(stopForeground: Boolean) {
        virtualDisplay?.release()
        virtualDisplay = null
        mediaProjection?.unregisterCallback(projectionCallback)
        mediaProjection = null
        (application as AssistLinkApplication).consentLedger.revoke(Capability.SCREEN_VIEW)
        if (stopForeground) {
            stopForeground(STOP_FOREGROUND_REMOVE)
            stopSelf()
        }
    }

    override fun onDestroy() {
        cleanUp(stopForeground = false)
        super.onDestroy()
    }

    companion object {
        const val ACTION_START = "app.assistlink.companion.START_CAPTURE"
        const val ACTION_STOP = "app.assistlink.companion.STOP_CAPTURE"
        const val EXTRA_RESULT_CODE = "result_code"
        const val EXTRA_RESULT_DATA = "result_data"
        private const val CHANNEL_ID = "assistlink_capture"
        private const val NOTIFICATION_ID = 4001

        fun startIntent(context: Context, resultCode: Int, data: Intent): Intent =
            Intent(context, ScreenCaptureService::class.java).apply {
                action = ACTION_START
                putExtra(EXTRA_RESULT_CODE, resultCode)
                putExtra(EXTRA_RESULT_DATA, data)
            }

        fun stopIntent(context: Context): Intent =
            Intent(context, ScreenCaptureService::class.java).apply { action = ACTION_STOP }
    }
}

/**
 * Placeholder for the surface that a WebRTC VideoCapturer writes into.
 *
 * The real implementation feeds the VirtualDisplay into a
 * `SurfaceTextureHelper` -> `CustomVideoCapturer` pipeline so frames are
 * pushed to the peer connection instead of being drawn on screen. Kept behind a
 * single function boundary so capture can be unit-tested without WebRTC.
 */
internal object SurfaceBridge {
    fun createInputSurface(): android.view.Surface =
        android.media.ImageReader.newInstance(1, 1, android.graphics.PixelFormat.RGBA_8888, 2).surface
}
