package az.sifte.feature.auth

import android.content.Context
import android.util.Log
import androidx.compose.runtime.Composable
import androidx.compose.runtime.remember
import androidx.compose.ui.platform.LocalContext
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
import az.sifte.core.network.LoginOptions
import com.google.android.libraries.identity.googleid.GetSignInWithGoogleOption
import com.google.android.libraries.identity.googleid.GoogleIdTokenCredential
import com.google.android.libraries.identity.googleid.GoogleIdTokenParsingException

private const val TAG = "GoogleAccount"

/** [context] must belong to the activity on screen: Google's window opens on top of it. */
class CredentialManagerPicker(private val context: Context) : GoogleAccountPicker {
    override suspend fun pick(clientId: String): AccountResult = try {
        val request = GetCredentialRequest(listOf(GetSignInWithGoogleOption.Builder(clientId).build()))
        val credential = CredentialManager.create(context).getCredential(context, request).credential
        if (credential is CustomCredential && credential.type in GOOGLE_TYPES) {
            AccountResult.Token(GoogleIdTokenCredential.createFrom(credential.data).idToken)
        } else {
            AccountResult.Failed
        }
    } catch (e: GetCredentialException) {
        // A wrong client id or signing certificate can also arrive as "cancelled", so the reason goes to the log.
        Log.w(TAG, "Google sign-in: ${e.type}", e)
        when (e) {
            is GetCredentialCancellationException -> AccountResult.Cancelled
            is NoCredentialException -> AccountResult.NoAccount
            is GetCredentialProviderConfigurationException, is GetCredentialUnsupportedException -> AccountResult.Unavailable
            else -> AccountResult.Failed
        }
    } catch (e: GoogleIdTokenParsingException) {
        Log.w(TAG, "Google sign-in: unreadable token", e)
        AccountResult.Failed
    }

    private companion object {
        val GOOGLE_TYPES = setOf(
            GoogleIdTokenCredential.TYPE_GOOGLE_ID_TOKEN_CREDENTIAL,
            GoogleIdTokenCredential.TYPE_GOOGLE_ID_TOKEN_SIWG_CREDENTIAL,
        )
    }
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

@Composable
internal actual fun rememberGoogleAccountPicker(): GoogleAccountPicker {
    val context = LocalContext.current
    return remember(context) { CredentialManagerPicker(context) }
}

internal actual fun LoginOptions.googleClientIdHere(): String? = googleClientId

/** Sign in with Apple is only offered on Apple's own devices. */
internal actual val appleAccountPicker: AppleAccountPicker? = null
