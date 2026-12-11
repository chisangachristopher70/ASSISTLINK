package app.assistlink.companion.session

import kotlinx.serialization.SerialName
import kotlinx.serialization.Serializable

/** Wire models mirroring the AssistLink web API (src/lib/domain.ts). */

@Serializable
data class JoinRequest(
    val code: String,
    @SerialName("display_name") val displayName: String,
    @SerialName("device_name") val deviceName: String,
    val platform: String = "android",
    @SerialName("android_version") val androidVersion: String,
)

@Serializable
data class JoinResponse(
    @SerialName("session_id") val sessionId: String,
    val code: String,
    val status: String,
)

@Serializable
data class ConsentUpdate(
    @SerialName("session_id") val sessionId: String,
    val capability: String,
    val decision: String, // granted | denied | revoked
    val method: String = "android_notification_action",
)

@Serializable
data class SignalEnvelope(
    val kind: String,          // offer | answer | ice | bye
    val payload: String,        // JSON-encoded SDP / ICE candidate
    @SerialName("from_device") val fromDevice: String,
)

@Serializable
data class ControlEvent(
    val action: String,        // tap | swipe | scroll
    val x: Float,              // normalised 0..1
    val y: Float,
    @SerialName("to_x") val toX: Float? = null,
    @SerialName("to_y") val toY: Float? = null,
    val duration: Long = 60L,
)

@Serializable
data class ApiError(val error: String? = null, val message: String? = null)
