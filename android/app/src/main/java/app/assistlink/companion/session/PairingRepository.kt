package app.assistlink.companion.session

import app.assistlink.companion.util.SecurePrefs
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.withContext
import kotlinx.serialization.json.Json
import okhttp3.MediaType.Companion.toMediaType
import okhttp3.OkHttpClient
import okhttp3.Request
import okhttp3.RequestBody.Companion.toRequestBody
import java.io.IOException
import java.util.concurrent.TimeUnit

/**
 * HTTP client for the AssistLink API.
 *
 * Every request carries the owner's bearer token (`Authorization: Bearer …`),
 * which is minted by the web app and copied to the device during pairing.
 * No service-role key ever exists on the phone.
 */
class PairingRepository(
    private val baseUrl: String,
    private val prefs: SecurePrefs,
) {
    private val json = Json { ignoreUnknownKeys = true; encodeDefaults = true }
    private val client = OkHttpClient.Builder()
        .connectTimeout(15, TimeUnit.SECONDS)
        .readTimeout(30, TimeUnit.SECONDS)
        .build()

    @Throws(IOException::class)
    suspend fun join(code: String, displayName: String, deviceName: String, androidVersion: String): JoinResponse =
        withContext(Dispatchers.IO) {
            val body = json.encodeToString(
                JoinRequest.serializer(),
                JoinRequest(
                    code = code.uppercase().replace(Regex("[^A-Z0-9]"), "").let {
                        if (it.length == 8) "${it.take(4)}-${it.drop(4)}" else it
                    },
                    displayName = displayName,
                    deviceName = deviceName,
                    androidVersion = androidVersion,
                ),
            )
            val request = Request.Builder()
                .url("$baseUrl/api/companion/join")
                .post(body.toRequestBody(JSON))
                .apply { prefs.accessToken?.let { header("Authorization", "Bearer $it") } }
                .build()

            client.newCall(request).execute().use { response ->
                val text = response.body?.string().orEmpty()
                if (!response.isSuccessful) {
                    val error = runCatching { json.decodeFromString(ApiError.serializer(), text) }.getOrNull()
                    throw IOException(error?.error ?: error?.message ?: "Join failed (${response.code})")
                }
                json.decodeFromString(JoinResponse.serializer(), text)
            }
        }

    @Throws(IOException::class)
    suspend fun updateConsent(sessionId: String, capability: String, decision: String) =
        withContext(Dispatchers.IO) {
            val body = json.encodeToString(
                ConsentUpdate.serializer(),
                ConsentUpdate(sessionId = sessionId, capability = capability, decision = decision),
            )
            val request = Request.Builder()
                .url("$baseUrl/api/companion/consent")
                .post(body.toRequestBody(JSON))
                .apply { prefs.accessToken?.let { header("Authorization", "Bearer $it") } }
                .build()
            client.newCall(request).execute().use { response ->
                if (!response.isSuccessful) {
                    throw IOException("Consent update rejected (${response.code})")
                }
            }
        }

    @Throws(IOException::class)
    suspend fun endSession(sessionId: String, reason: String) = withContext(Dispatchers.IO) {
        val body = """{"session_id":"$sessionId","reason":"$reason"}"""
        val request = Request.Builder()
            .url("$baseUrl/api/companion/end")
            .post(body.toRequestBody(JSON))
            .apply { prefs.accessToken?.let { header("Authorization", "Bearer $it") } }
            .build()
        client.newCall(request).execute().use { response ->
            if (!response.isSuccessful) throw IOException("End request failed (${response.code})")
        }
    }

    companion object {
        private val JSON = "application/json; charset=utf-8".toMediaType()
    }
}
