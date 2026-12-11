package app.assistlink.companion.session

import android.content.Context
import android.content.Intent
import app.assistlink.companion.AssistLinkApplication
import app.assistlink.companion.consent.Capability
import app.assistlink.companion.input.AssistAccessibilityService
import app.assistlink.companion.util.AssistLog
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.flow.asStateFlow

/**
 * Owns the lifecycle of one support session on the device.
 *
 * The state machine is intentionally linear and observable:
 *
 *   Idle -> Joined -> (owner grants capabilities) -> Streaming -> Paused -> Ended
 *
 * Every transition that *starts* something (capture, input) checks the
 * on-device consent ledger. Every transition that *stops* something also
 * mirrors the revocation to the server. A server-driven pause or end always
 * wins: the controller never re-enables a capability the server reports off.
 */
class SessionController(context: Context) {

    private val app = context.applicationContext as AssistLinkApplication

    sealed interface Phase {
        data object Idle : Phase
        data class Joined(val sessionId: String, val code: String) : Phase
        data class Streaming(val sessionId: String) : Phase
        data class Paused(val sessionId: String, val reason: String) : Phase
        data class Ended(val sessionId: String, val reason: String) : Phase
    }

    private val _phase = MutableStateFlow<Phase>(Phase.Idle)
    val phase: StateFlow<Phase> = _phase.asStateFlow()

    val consent = app.consentLedger.state

    /** Filled by the Activity after the owner picks what to share. */
    private var pendingProjection: Pair<Int, Intent>? = null

    fun rememberProjectionResult(resultCode: Int, data: Intent) {
        pendingProjection = resultCode to data
    }

    fun consumeProjectionResult(): Pair<Int, Intent>? =
        pendingProjection.also { pendingProjection = null }

    fun onJoined(sessionId: String, code: String) {
        app.consentLedger.beginSession(sessionId)
        _phase.value = Phase.Joined(sessionId, code)
        AssistLog.i("Session joined: $code")
    }

    /** Called after the owner approves screen viewing in the UI. */
    fun onScreenGranted() {
        app.consentLedger.grant(Capability.SCREEN_VIEW)
        val joined = _phase.value as? Phase.Joined
        if (joined != null) _phase.value = Phase.Streaming(joined.sessionId)
    }

    fun onInputGranted() {
        if (!AssistAccessibilityService.isAvailable()) {
            AssistLog.w("Input consent granted in-app, but the service is not enabled in Settings")
            return
        }
        app.consentLedger.grant(Capability.REMOTE_INPUT)
    }

    /** Server or owner asked to pause — everything stops until resumed. */
    fun onPaused(reason: String) {
        app.consentLedger.setPaused(true)
        val id = currentSessionId() ?: return
        _phase.value = Phase.Paused(id, reason)
        AssistLog.i("Session paused: $reason")
    }

    fun onResumed() {
        app.consentLedger.setPaused(false)
        val id = currentSessionId() ?: return
        _phase.value = Phase.Streaming(id)
    }

    /**
     * Ends the session for good. Removes every grant from both the ledger and
     * encrypted storage, so a later session starts from a clean slate.
     */
    fun onEnded(reason: String) {
        val id = currentSessionId()
        app.consentLedger.endSession()
        if (id != null) _phase.value = Phase.Ended(id, reason)
        AssistLog.i("Session ended: $reason")
    }

    /** The owner tapped "Stop sharing" inside the app. */
    fun ownerStopSharing() {
        app.consentLedger.revoke(Capability.SCREEN_VIEW)
        val id = currentSessionId() ?: return
        if (id.isNotEmpty()) {
            (_phase.value as? Phase.Streaming)?.let { _phase.value = Phase.Joined(id, "—") }
        }
        AssistLog.i("Owner stopped screen sharing")
    }

    fun currentSessionId(): String? = _phase.value.let {
        when (it) {
            is Phase.Joined -> it.sessionId
            is Phase.Streaming -> it.sessionId
            is Phase.Paused -> it.sessionId
            is Phase.Ended -> it.sessionId
            Phase.Idle -> null
        }
    }
}
