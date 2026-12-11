package app.assistlink.companion.consent

import app.assistlink.companion.util.SecurePrefs
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.flow.asStateFlow

/** The three capabilities the companion can ever perform. */
enum class Capability(val wire: String, val label: String) {
    SCREEN_VIEW("screen_view", "Screen viewing"),
    REMOTE_INPUT("remote_input", "Input assistance"),
    FILE_TRANSFER("file_transfer", "File transfer"),
}

/**
 * Authoritative, on-device record of what the owner has approved for the
 * current session.
 *
 * Two independent gates must both be open before an action runs:
 *   1. The server's consent_grants row is `granted` (set by the owner's web UI
 *      or an in-app confirmation that calls the same RPC endpoint).
 *   2. This local ledger is granted (set only from the owner tapping Allow).
 *
 * Keeping the second gate on-device means a compromised server or stolen
 * agent token still cannot make the phone share its screen.
 */
class ConsentLedger(private val prefs: SecurePrefs) {

    data class Snapshot(
        val sessionId: String?,
        val capabilities: Map<Capability, Boolean>,
        val paused: Boolean,
    ) {
        fun granted(capability: Capability) = capabilities[capability] == true && !paused
        val anyGranted get() = capabilities.values.any { it }
    }

    private val _state = MutableStateFlow(Snapshot(null, emptyMap(), false))
    val state: StateFlow<Snapshot> = _state.asStateFlow()

    /** Called when a session is accepted, before any capability is granted. */
    fun beginSession(sessionId: String) {
        _state.value = Snapshot(
            sessionId = sessionId,
            capabilities = Capability.entries.associateWith { prefs.hasConsent(sessionId, it.wire) },
            paused = false,
        )
    }

    fun grant(capability: Capability): Boolean {
        val sessionId = _state.value.sessionId ?: return false
        prefs.setConsent(sessionId, capability.wire, true)
        _state.value = _state.value.copy(
            capabilities = _state.value.capabilities + (capability to true),
        )
        return true
    }

    fun revoke(capability: Capability): Boolean {
        val sessionId = _state.value.sessionId ?: return false
        prefs.setConsent(sessionId, capability.wire, false)
        _state.value = _state.value.copy(
            capabilities = _state.value.capabilities + (capability to false),
        )
        return true
    }

    fun setPaused(paused: Boolean) {
        _state.value = _state.value.copy(paused = paused)
    }

    /** Tear down every grant. Used by "End session" and the notification stop. */
    fun endSession() {
        _state.value.sessionId?.let { prefs.clearConsent(it) }
        _state.value = Snapshot(null, emptyMap(), false)
    }

    fun canPerform(capability: Capability): Boolean = _state.value.granted(capability)
}
