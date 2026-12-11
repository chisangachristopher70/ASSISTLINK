package app.assistlink.companion.util

import android.util.Log
import app.assistlink.companion.BuildConfig

/**
 * Logging wrapper.
 *
 * Verbose diagnostics are compiled out of release builds, and no log call may
 * contain screen content, file contents, tokens or accessibility node text.
 */
object AssistLog {
    private const val TAG = "AssistLink"

    fun d(message: String) {
        if (BuildConfig.DEBUG) Log.d(TAG, message)
    }

    fun i(message: String) = Log.i(TAG, message)

    fun w(message: String) = Log.w(TAG, message)

    fun e(message: String, error: Throwable? = null) = Log.e(TAG, message, error)
}
