package app.assistlink.companion.ui

import android.app.Application
import android.content.Intent
import android.os.Build
import androidx.lifecycle.AndroidViewModel
import androidx.lifecycle.viewModelScope
import app.assistlink.companion.AssistLinkApplication
import app.assistlink.companion.consent.Capability
import app.assistlink.companion.input.AssistAccessibilityService
import app.assistlink.companion.session.SessionController
import app.assistlink.companion.util.AssistLog
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.flow.asStateFlow
import kotlinx.coroutines.launch

data class UiState(
    val code: String = "",
    val joining: Boolean = false,
    val joinError: String? = null,
    val sessionCode: String? = null,
    val sessionId: String? = null,
    val screenGranted: Boolean = false,
    val inputGranted: Boolean = false,
    val accessibilityEnabled: Boolean = false,
    val paused: Boolean = false,
    val statusLine: String = "Not in a session",
    val fingerprint: String = "",
    val androidVersion: String = "",
    val model: String = "",
)

class CompanionViewModel(app: Application) : AndroidViewModel(app) {

    private val assist = app as AssistLinkApplication
    val controller = SessionController(app)

    private val _state = MutableStateFlow(UiState())
    val state: StateFlow<UiState> = _state.asStateFlow()

    init {
        refreshPermissionState()
        _state.value = _state.value.copy(
            fingerprint = assist.securePrefs.deviceFingerprint(),
            androidVersion = "Android ${Build.VERSION.RELEASE} (API ${Build.VERSION.SDK_INT})",
            model = "${Build.MANUFACTURER} ${Build.MODEL}",
            statusLine = readinessLine(),
        )
    }

    fun onCodeChange(value: String) {
        val cleaned = value.uppercase().filter { it.isLetterOrDigit() }.take(8)
        val pretty = if (cleaned.length > 4) "${cleaned.take(4)}-${cleaned.drop(4)}" else cleaned
        _state.value = _state.value.copy(code = pretty, joinError = null)
    }

    fun join() {
        val code = _state.value.code
        if (code.replace("-", "").length != 8) {
            _state.value = _state.value.copy(joinError = "Enter the 8-character session code.")
            return
        }
        if (assist.securePrefs.accessToken.isNullOrBlank()) {
            _state.value = _state.value.copy(
                joinError = "Pair this device from the AssistLink web console first: Devices → Add device → copy pairing token.",
            )
            return
        }
        _state.value = _state.value.copy(joining = true, joinError = null)
        viewModelScope.launch {
            try {
                val response = assist.pairing.join(
                    code = code,
                    displayName = assist.securePrefs.displayName,
                    deviceName = "${Build.MANUFACTURER} ${Build.MODEL}",
                    androidVersion = "Android ${Build.VERSION.RELEASE}",
                )
                controller.onJoined(response.sessionId, response.code)
                _state.value = _state.value.copy(
                    joining = false,
                    sessionId = response.sessionId,
                    sessionCode = response.code,
                    statusLine = "Waiting for the agent's request",
                )
            } catch (error: Exception) {
                AssistLog.w("Join failed: ${error.message}")
                _state.value = _state.value.copy(
                    joining = false,
                    joinError = error.message ?: "Could not join that session.",
                )
            }
        }
    }

    /** Runs after the owner accepts Android's MediaProjection dialog. */
    fun onProjectionConsentGranted(resultCode: Int, data: Intent) {
        controller.rememberProjectionResult(resultCode, data)
        controller.onScreenGranted()
        _state.value = _state.value.copy(
            screenGranted = true,
            statusLine = "Sharing — the indicator stays visible",
        )
        viewModelScope.launch {
            val sessionId = _state.value.sessionId ?: return@launch
            runCatching {
                assist.pairing.updateConsent(sessionId, Capability.SCREEN_VIEW.wire, "granted")
            }.onFailure { AssistLog.w("Consent mirror failed: ${it.message}") }
        }
    }

    fun onProjectionConsentDenied() {
        _state.value = _state.value.copy(
            screenGranted = false,
            statusLine = "Screen share cancelled — nothing is being captured",
        )
    }

    fun onOwnerStoppedSharing() {
        controller.ownerStopSharing()
        _state.value = _state.value.copy(
            screenGranted = false,
            statusLine = "You stopped sharing",
        )
        viewModelScope.launch {
            val sessionId = _state.value.sessionId ?: return@launch
            runCatching {
                assist.pairing.updateConsent(sessionId, Capability.SCREEN_VIEW.wire, "revoked")
            }
        }
    }

    fun grantInput() {
        if (!_state.value.accessibilityEnabled) {
            _state.value = _state.value.copy(
                statusLine = "Enable AssistLink under Settings → Accessibility first",
            )
            return
        }
        controller.onInputGranted()
        _state.value = _state.value.copy(
            inputGranted = true,
            statusLine = "Input assistance enabled — you can revoke any time",
        )
        viewModelScope.launch {
            val sessionId = _state.value.sessionId ?: return@launch
            runCatching {
                assist.pairing.updateConsent(sessionId, Capability.REMOTE_INPUT.wire, "granted")
            }
        }
    }

    fun revokeInput() {
        controller.consent.value.sessionId?.let {
            assist.consentLedger.revoke(Capability.REMOTE_INPUT)
        }
        _state.value = _state.value.copy(inputGranted = false, statusLine = "Input assistance revoked")
        viewModelScope.launch {
            val sessionId = _state.value.sessionId ?: return@launch
            runCatching {
                assist.pairing.updateConsent(sessionId, Capability.REMOTE_INPUT.wire, "revoked")
            }
        }
    }

    fun pauseForMe() {
        controller.onPaused("owner_paused")
        _state.value = _state.value.copy(paused = true, statusLine = "Paused by you")
    }

    fun resume() {
        controller.onResumed()
        _state.value = _state.value.copy(paused = false, statusLine = "Session active")
    }

    fun endSession() {
        val sessionId = _state.value.sessionId
        controller.onEnded("ended_by_device_owner")
        _state.value = _state.value.copy(
            sessionId = null,
            sessionCode = null,
            screenGranted = false,
            inputGranted = false,
            paused = false,
            statusLine = "Session ended",
        )
        if (sessionId != null) {
            viewModelScope.launch {
                runCatching { assist.pairing.endSession(sessionId, "ended_by_device_owner") }
            }
        }
    }

    fun refreshPermissionState() {
        val accessibility = AssistAccessibilityService.isAvailable()
        _state.value = _state.value.copy(
            accessibilityEnabled = accessibility,
            statusLine = readinessLine(),
        )
    }

    private fun readinessLine(): String = when {
        _state.value.sessionId != null -> _state.value.statusLine
        AssistAccessibilityService.isAvailable() ->
            "Accessibility enabled · no active session"
        else -> "Ready · screen sharing off"
    }
}
