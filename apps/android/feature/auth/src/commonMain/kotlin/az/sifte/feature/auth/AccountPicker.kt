package az.sifte.feature.auth

import androidx.compose.runtime.Composable
import az.sifte.core.network.LoginOptions
import az.sifte.core.network.SessionManager
import kotlinx.coroutines.flow.drop
import kotlinx.coroutines.flow.filterNotNull

/** What came back from Google's or Apple's own sign-in window. */
sealed interface AccountResult {
    /**
     * [name]: given by Apple to the app only, and only the first time. [authorizationCode]: Apple only; lets the
     * server revoke the sign-in when the account is deleted.
     */
    data class Token(val idToken: String, val name: String? = null, val authorizationCode: String? = null) : AccountResult
    /** The user closed the window. */
    data object Cancelled : AccountResult
    /** No Google account on this phone. */
    data object NoAccount : AccountResult
    /** No Google Play services, or too old. */
    data object Unavailable : AccountResult
    data object Failed : AccountResult
}

/** Asks the user to choose a Google account. */
fun interface GoogleAccountPicker {
    /** [clientId]: the OAuth client id the ID token is made for. */
    suspend fun pick(clientId: String): AccountResult
}

/** Opens Sign in with Apple. */
fun interface AppleAccountPicker {
    suspend fun pick(): AccountResult
}

@Composable
internal expect fun rememberGoogleAccountPicker(): GoogleAccountPicker

/** The client id to use on this platform; null = Google sign-in is not set up for it. */
internal expect fun LoginOptions.googleClientIdHere(): String?

/** null where Apple's sign-in does not exist. */
internal expect val appleAccountPicker: AppleAccountPicker?

/** Runs [action] each time the user leaves the account, also when the server ends the session. Never returns. */
suspend fun SessionManager.onEachSignOut(action: suspend () -> Unit) {
    // The first value only says how the app started.
    signedIn.filterNotNull().drop(1).collect { signedIn -> if (!signedIn) action() }
}
