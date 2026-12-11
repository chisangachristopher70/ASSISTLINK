package app.assistlink.companion.util

import android.content.Context
import android.content.SharedPreferences
import androidx.security.crypto.EncryptedSharedPreferences
import androidx.security.crypto.MasterKey
import java.security.MessageDigest
import java.util.UUID

/**
 * Encrypted local storage for the pairing token and per-session consent record.
 *
 * Uses EncryptedSharedPreferences (AES-256-GCM, key in the Android Keystore).
 * Nothing here is ever uploaded without an explicit user action.
 */
class SecurePrefs(context: Context) {

    private val prefs: SharedPreferences = run {
        val masterKey = MasterKey.Builder(context)
            .setKeyScheme(MasterKey.KeyScheme.AES256_GCM)
            .build()
        EncryptedSharedPreferences.create(
            context,
            "assistlink_secure",
            masterKey,
            EncryptedSharedPreferences.PrefKeyEncryptionScheme.AES256_SIV,
            EncryptedSharedPreferences.PrefValueEncryptionScheme.AES256_GCM,
        )
    }

    /** Stable, random device identifier generated on first launch. */
    val deviceId: String
        get() = prefs.getString(KEY_DEVICE_ID, null) ?: UUID.randomUUID().toString().also {
            prefs.edit().putString(KEY_DEVICE_ID, it).apply()
        }

    var accessToken: String?
        get() = prefs.getString(KEY_ACCESS_TOKEN, null)
        set(value) = prefs.edit().putString(KEY_ACCESS_TOKEN, value).apply()

    var displayName: String
        get() = prefs.getString(KEY_DISPLAY_NAME, null) ?: "Android device"
        set(value) = prefs.edit().putString(KEY_DISPLAY_NAME, value).apply()

    fun setConsent(sessionId: String, capability: String, granted: Boolean) {
        prefs.edit().putBoolean("consent:$sessionId:$capability", granted).apply()
    }

    fun hasConsent(sessionId: String, capability: String): Boolean =
        prefs.getBoolean("consent:$sessionId:$capability", false)

    fun clearConsent(sessionId: String) {
        prefs.edit().apply {
            prefs.all.keys
                .filter { it.startsWith("consent:$sessionId:") }
                .forEach { remove(it) }
        }.apply()
    }

    /**
     * Produces a short, non-reversible fingerprint the support agent can compare
     * out loud during pairing. Never the raw device id.
     */
    fun deviceFingerprint(): String {
        val digest = MessageDigest.getInstance("SHA-256").digest(deviceId.toByteArray())
        return digest.take(4).joinToString(":") { "%02X".format(it) }
    }

    companion object {
        private const val KEY_DEVICE_ID = "device_id"
        private const val KEY_ACCESS_TOKEN = "access_token"
        private const val KEY_DISPLAY_NAME = "display_name"
    }
}
