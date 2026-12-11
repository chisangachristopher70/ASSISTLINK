package app.assistlink.companion.capture

import android.content.BroadcastReceiver
import android.content.Context
import android.content.Intent
import app.assistlink.companion.AssistLinkApplication
import app.assistlink.companion.consent.Capability
import app.assistlink.companion.util.AssistLog
import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.launch

/**
 * Handles the "Stop sharing" notification action.
 *
 * Revokes consent locally *first* so that even if the network call fails the
 * phone stops capturing immediately. The server revocation is best-effort and
 * retried by the session manager.
 */
class StopSharingReceiver : BroadcastReceiver() {

    override fun onReceive(context: Context, intent: Intent) {
        if (intent.action != ScreenCaptureService.ACTION_STOP) return

        val app = context.applicationContext as AssistLinkApplication
        val sessionId = app.consentLedger.state.value.sessionId

        app.consentLedger.revoke(Capability.SCREEN_VIEW)
        context.startService(ScreenCaptureService.stopIntent(context))
        AssistLog.i("Stop-sharing action received for session=$sessionId")

        if (sessionId != null) {
            val pending = goAsync()
            CoroutineScope(Dispatchers.IO).launch {
                try {
                    app.pairing.updateConsent(sessionId, Capability.SCREEN_VIEW.wire, "revoked")
                } catch (error: Exception) {
                    AssistLog.w("Could not mirror revocation to server: ${error.message}")
                } finally {
                    pending.finish()
                }
            }
        }
    }
}
