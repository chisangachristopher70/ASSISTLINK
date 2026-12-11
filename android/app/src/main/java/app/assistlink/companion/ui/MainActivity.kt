package app.assistlink.companion.ui

import android.content.Intent
import android.media.projection.MediaProjectionManager
import android.os.Build
import android.os.Bundle
import android.provider.Settings
import androidx.activity.ComponentActivity
import androidx.activity.compose.setContent
import androidx.activity.result.contract.ActivityResultContracts
import androidx.activity.viewModels
import app.assistlink.companion.capture.ScreenCaptureService
import app.assistlink.companion.util.AssistLog

/**
 * The companion app's single screen.
 *
 * Responsibilities:
 *  - show the pairing state and device fingerprint
 *  - join a session by code (server verifies the owner's role)
 *  - display every capability with an explicit Allow / Revoke control
 *  - hand off to Android's own dialogs for MediaProjection and Accessibility
 *
 * There is no hidden path: every capability listed here requires a tap from the
 * person holding the phone.
 */
class MainActivity : ComponentActivity() {

    private val viewModel: CompanionViewModel by viewModels()

    /** Android's own MediaProjection consent dialog result. */
    private val projectionLauncher = registerForActivityResult(
        ActivityResultContracts.StartActivityForResult(),
    ) { result ->
        val data = result.data
        if (result.resultCode == RESULT_OK && data != null) {
            viewModel.onProjectionConsentGranted(result.resultCode, data)
            startCaptureService(result.resultCode, data)
        } else {
            // Dismissing the system dialog is a denial. Nothing is captured.
            viewModel.onProjectionConsentDenied()
        }
    }

    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        setContent {
            CompanionTheme {
                CompanionScreen(
                    viewModel = viewModel,
                    onRequestScreenShare = ::requestScreenShare,
                    onOpenAccessibilitySettings = ::openAccessibilitySettings,
                    onStopSharing = ::stopSharing,
                )
            }
        }
    }

    /**
     * Ask Android for consent. We never retain the permission: a fresh request
     * is required for every new capture session, by platform design.
     */
    private fun requestScreenShare() {
        val manager = getSystemService(MediaProjectionManager::class.java)
        projectionLauncher.launch(manager.createScreenCaptureIntent())
    }

    private fun startCaptureService(resultCode: Int, data: Intent) {
        val intent = ScreenCaptureService.startIntent(this, resultCode, data)
        if (Build.VERSION.SDK_INT >= 26) startForegroundService(intent) else startService(intent)
        AssistLog.i("Capture service requested after owner consent")
    }

    private fun stopSharing() {
        startService(ScreenCaptureService.stopIntent(this))
        viewModel.onOwnerStoppedSharing()
    }

    /**
     * Accessibility cannot be enabled programmatically — by design. We open the
     * exact settings page and let the owner decide.
     */
    private fun openAccessibilitySettings() {
        startActivity(
            Intent(Settings.ACTION_ACCESSIBILITY_SETTINGS)
                .addFlags(Intent.FLAG_ACTIVITY_NEW_TASK),
        )
    }

    override fun onResume() {
        super.onResume()
        viewModel.refreshPermissionState()
    }
}
