package az.sifte.feature.auth

import androidx.compose.runtime.Composable
import az.sifte.core.network.LoginOptions
import az.sifte.core.network.SifteJson
import io.ktor.client.HttpClient
import io.ktor.client.request.forms.submitForm
import io.ktor.client.statement.bodyAsText
import io.ktor.http.URLBuilder
import io.ktor.http.isSuccess
import io.ktor.http.parameters
import kotlin.coroutines.resume
import kotlin.io.encoding.Base64
import kotlinx.cinterop.ExperimentalForeignApi
import kotlinx.cinterop.addressOf
import kotlinx.cinterop.usePinned
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.suspendCancellableCoroutine
import kotlinx.coroutines.withContext
import kotlinx.io.IOException
import kotlinx.serialization.SerialName
import kotlinx.serialization.Serializable
import platform.AuthenticationServices.ASPresentationAnchor
import platform.AuthenticationServices.ASWebAuthenticationPresentationContextProvidingProtocol
import platform.AuthenticationServices.ASWebAuthenticationSession
import platform.AuthenticationServices.ASWebAuthenticationSessionErrorCodeCanceledLogin
import platform.CoreCrypto.CC_SHA256
import platform.CoreCrypto.CC_SHA256_DIGEST_LENGTH
import platform.Foundation.NSError
import platform.Foundation.NSURL
import platform.Foundation.NSURLComponents
import platform.Foundation.NSURLQueryItem
import platform.Security.SecRandomCopyBytes
import platform.Security.kSecRandomDefault
import platform.UIKit.UIWindow
import platform.darwin.NSObject

@Serializable private data class TokenReply(@SerialName("id_token") val idToken: String? = null)

/**
 * Google sign-in in the system browser window with PKCE (RFC 8252), the way Google documents for iOS apps without
 * its SDK. An iOS client has no secret; the code verifier proves that the code came back to this app.
 */
internal object WebGooglePicker : GoogleAccountPicker {
    override suspend fun pick(clientId: String): AccountResult {
        val scheme = clientId.split('.').reversed().joinToString(".")
        val redirect = "$scheme:/oauth2redirect"
        val verifier = randomText()
        val state = randomText()
        val address = URLBuilder("https://accounts.google.com/o/oauth2/v2/auth").apply {
            parameters.append("client_id", clientId)
            parameters.append("redirect_uri", redirect)
            parameters.append("response_type", "code")
            parameters.append("scope", "openid email profile")
            parameters.append("code_challenge", encode(sha256(verifier.encodeToByteArray())))
            parameters.append("code_challenge_method", "S256")
            parameters.append("state", state)
            parameters.append("prompt", "select_account")
        }.buildString()

        val (callback, error) = withContext(Dispatchers.Main) { openWindow(address, scheme) }
        if (callback == null) {
            return if (error?.code == ASWebAuthenticationSessionErrorCodeCanceledLogin) AccountResult.Cancelled else AccountResult.Failed
        }
        val query = NSURLComponents(uRL = callback, resolvingAgainstBaseURL = false).queryItems.orEmpty()
            .filterIsInstance<NSURLQueryItem>().associate { it.name to it.value }
        if (query["state"] != state) return AccountResult.Failed
        val code = query["code"] ?: return if (query["error"] == "access_denied") AccountResult.Cancelled else AccountResult.Failed
        return exchange(code, clientId, redirect, verifier)
    }

    private suspend fun exchange(code: String, clientId: String, redirect: String, verifier: String): AccountResult {
        val client = HttpClient()
        return try {
            val reply = client.submitForm(
                url = "https://oauth2.googleapis.com/token",
                formParameters = parameters {
                    append("grant_type", "authorization_code")
                    append("code", code)
                    append("client_id", clientId)
                    append("redirect_uri", redirect)
                    append("code_verifier", verifier)
                },
            )
            val token = if (reply.status.isSuccess()) SifteJson.decodeFromString<TokenReply>(reply.bodyAsText()).idToken else null
            token?.let { AccountResult.Token(it) } ?: AccountResult.Failed
        } catch (e: IOException) {
            throw AuthNetworkException(e)
        } finally {
            client.close()
        }
    }

    private suspend fun openWindow(address: String, scheme: String): Pair<NSURL?, NSError?> = suspendCancellableCoroutine { waiting ->
        val session = ASWebAuthenticationSession(
            uRL = requireNotNull(NSURL.URLWithString(address)),
            callbackURLScheme = scheme,
        ) { url, error -> if (waiting.isActive) waiting.resume(url to error) }
        session.presentationContextProvider = anchor
        waiting.invokeOnCancellation { session.cancel() }
        if (!session.start() && waiting.isActive) waiting.resume(null to null)
    }

    /** A class with one instance, not an `object`: Kotlin/Native cannot create singletons of Objective-C classes. */
    private val anchor = Anchor()

    private class Anchor : NSObject(), ASWebAuthenticationPresentationContextProvidingProtocol {
        override fun presentationAnchorForWebAuthenticationSession(session: ASWebAuthenticationSession): ASPresentationAnchor =
            keyWindow() ?: UIWindow()
    }

    private fun encode(bytes: ByteArray): String = Base64.UrlSafe.withPadding(Base64.PaddingOption.ABSENT).encode(bytes)

    @OptIn(ExperimentalForeignApi::class)
    private fun randomText(): String {
        val bytes = ByteArray(32)
        val status = bytes.usePinned { SecRandomCopyBytes(kSecRandomDefault, bytes.size.toULong(), it.addressOf(0)) }
        check(status == 0) { "no random bytes: $status" }
        return encode(bytes)
    }

    @OptIn(ExperimentalForeignApi::class)
    private fun sha256(input: ByteArray): ByteArray {
        val digest = UByteArray(CC_SHA256_DIGEST_LENGTH)
        input.usePinned { source -> digest.usePinned { CC_SHA256(source.addressOf(0), input.size.toUInt(), it.addressOf(0)) } }
        return digest.toByteArray()
    }
}

@Composable
internal actual fun rememberGoogleAccountPicker(): GoogleAccountPicker = WebGooglePicker

internal actual fun LoginOptions.googleClientIdHere(): String? = googleIosClientId
