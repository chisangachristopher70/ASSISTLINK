package app.assistlink.companion

import android.app.Application
import app.assistlink.companion.consent.ConsentLedger
import app.assistlink.companion.session.PairingRepository
import app.assistlink.companion.util.SecurePrefs

/**
 * Single process entry point. Holds the small amount of shared state the
 * companion needs and nothing more:
 *   - SecurePrefs    : encrypted session token + pairing id
 *   - ConsentLedger  : in-memory + persisted record of which capability the
 *                      device owner approved for the *current* session
 *   - PairingRepository : HTTP client for the AssistLink API
 */
class AssistLinkApplication : Application() {

    lateinit var securePrefs: SecurePrefs
        private set

    lateinit var consentLedger: ConsentLedger
        private set

    lateinit var pairing: PairingRepository
        private set

    override fun onCreate() {
        super.onCreate()
        securePrefs = SecurePrefs(this)
        consentLedger = ConsentLedger(securePrefs)
        pairing = PairingRepository(BuildConfig.ASSISTLINK_BASE_URL, securePrefs)
    }
}
