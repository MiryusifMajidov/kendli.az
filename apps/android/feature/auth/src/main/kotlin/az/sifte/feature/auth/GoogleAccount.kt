package az.sifte.feature.auth

import android.content.Context
import android.util.Log
import androidx.credentials.ClearCredentialStateRequest
import androidx.credentials.CredentialManager
import androidx.credentials.CustomCredential
import androidx.credentials.GetCredentialRequest
import androidx.credentials.exceptions.ClearCredentialException
import androidx.credentials.exceptions.GetCredentialCancellationException
import androidx.credentials.exceptions.GetCredentialException
import androidx.credentials.exceptions.GetCredentialProviderConfigurationException
import androidx.credentials.exceptions.GetCredentialUnsupportedException
import androidx.credentials.exceptions.NoCredentialException
import az.sifte.core.network.SessionManager
import com.google.android.libraries.identity.googleid.GetSignInWithGoogleOption
import com.google.android.libraries.identity.googleid.GoogleIdTokenCredential
import com.google.android.libraries.identity.googleid.GoogleIdTokenParsingException
import kotlinx.coroutines.flow.drop
import kotlinx.coroutines.flow.filterNotNull

private const val TAG = "GoogleAccount"

sealed interface GoogleAccountResult {
    data class Token(val idToken: String) : GoogleAccountResult
    /** The user closed Google's window. */
    data object Cancelled : GoogleAccountResult
    /** No Google account on this phone. */
    data object NoAccount : GoogleAccountResult
    /** No Google Play services, or too old. */
    data object Unavailable : GoogleAccountResult
    data object Failed : GoogleAccountResult
}

/** Asks the user to choose a Google account. */
fun interface GoogleAccountPicker {
    /** [clientId]: the OAuth web client id the ID token is made for. */
    suspend fun pick(clientId: String): GoogleAccountResult
}

/** [context] must belong to the activity on screen: Google's window opens on top of it. */
class CredentialManagerPicker(private val context: Context) : GoogleAccountPicker {
    override suspend fun pick(clientId: String): GoogleAccountResult = try {
        val request = GetCredentialRequest(listOf(GetSignInWithGoogleOption.Builder(clientId).build()))
        val credential = CredentialManager.create(context).getCredential(context, request).credential
        if (credential is CustomCredential && credential.type in GOOGLE_TYPES) {
            GoogleAccountResult.Token(GoogleIdTokenCredential.createFrom(credential.data).idToken)
        } else {
            GoogleAccountResult.Failed
        }
    } catch (e: GetCredentialException) {
        // A wrong client id or signing certificate can also arrive as "cancelled", so the reason goes to the log.
        Log.w(TAG, "Google sign-in: ${e.type}", e)
        when (e) {
            is GetCredentialCancellationException -> GoogleAccountResult.Cancelled
            is NoCredentialException -> GoogleAccountResult.NoAccount
            is GetCredentialProviderConfigurationException, is GetCredentialUnsupportedException -> GoogleAccountResult.Unavailable
            else -> GoogleAccountResult.Failed
        }
    } catch (e: GoogleIdTokenParsingException) {
        Log.w(TAG, "Google sign-in: unreadable token", e)
        GoogleAccountResult.Failed
    }

    private companion object {
        val GOOGLE_TYPES = setOf(
            GoogleIdTokenCredential.TYPE_GOOGLE_ID_TOKEN_CREDENTIAL,
            GoogleIdTokenCredential.TYPE_GOOGLE_ID_TOKEN_SIWG_CREDENTIAL,
        )
    }
}

/** Runs [action] each time the user leaves the account, also when the server ends the session. Never returns. */
suspend fun SessionManager.onEachSignOut(action: suspend () -> Unit) {
    // The first value only says how the app started.
    signedIn.filterNotNull().drop(1).collect { signedIn -> if (!signedIn) action() }
}

/** Makes Google forget which account was used here, so the next sign-in asks again. */
suspend fun forgetGoogleAccount(context: Context) {
    try {
        CredentialManager.create(context).clearCredentialState(ClearCredentialStateRequest())
    } catch (e: ClearCredentialException) {
        // No Play services: there is nothing to forget.
        Log.w(TAG, "clearCredentialState: ${e.type}", e)
    }
}
