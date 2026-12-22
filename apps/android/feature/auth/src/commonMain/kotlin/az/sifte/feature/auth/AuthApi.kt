package az.sifte.feature.auth

import az.sifte.core.network.SifteHttp
import az.sifte.core.network.SifteJson
import io.ktor.client.call.body
import io.ktor.client.plugins.ResponseException
import io.ktor.client.request.patch
import io.ktor.client.request.post
import io.ktor.client.request.setBody
import io.ktor.client.statement.bodyAsText
import io.ktor.http.ContentType
import io.ktor.http.contentType
import kotlinx.io.IOException
import kotlinx.coroutines.CancellationException
import kotlinx.serialization.Serializable
import kotlinx.serialization.json.intOrNull
import kotlinx.serialization.json.jsonObject
import kotlinx.serialization.json.jsonPrimitive

/** How the one-time code is delivered. [api] is the value the API expects. */
enum class OtpChannel(val api: String) { Sms("sms"), WhatsApp("whatsapp") }

@Serializable private data class OtpRequestBody(val phone: String, val channel: String)
@Serializable private data class OtpVerifyBody(val phone: String, val code: String)
@Serializable private data class IdTokenBody(val idToken: String, val authorizationCode: String? = null)
@Serializable private data class NameBody(val name: String)

/** POST /auth/otp/request → seconds until the code expires and until a new one may be sent. */
@Serializable data class OtpRequested(val expiresIn: Int = 300, val resendIn: Int = ResendCountdown.DEFAULT_SECONDS)

/** POST /auth/otp/verify → fresh tokens; [isNewUser] is true the first time this phone signs in. */
@Serializable data class OtpVerified(
    val accessToken: String,
    val refreshToken: String,
    val expiresIn: Int = 3600,
    val isNewUser: Boolean = false,
)

/** POST /auth/google or /auth/apple → fresh tokens; [suggestedName] is the name on the account, for a new user to confirm. */
@Serializable data class AccountSignedIn(
    val accessToken: String,
    val refreshToken: String,
    val expiresIn: Int = 3600,
    val isNewUser: Boolean = false,
    val suggestedName: String? = null,
)

/** The calls of the sign-in flow (apps/api/src/auth/auth.controller.ts, users.controller.ts). */
class AuthApi(private val http: SifteHttp) {

    suspend fun signInWithGoogle(idToken: String): AccountSignedIn = signInWith("google", IdTokenBody(idToken))

    suspend fun signInWithApple(idToken: String, authorizationCode: String?): AccountSignedIn =
        signInWith("apple", IdTokenBody(idToken, authorizationCode))

    private suspend fun signInWith(provider: String, body: IdTokenBody): AccountSignedIn = call {
        http.client.post("auth/$provider") {
            contentType(ContentType.Application.Json)
            setBody(body)
        }.body()
    }

    suspend fun requestOtp(phoneE164: String, channel: OtpChannel): OtpRequested = call {
        http.client.post("auth/otp/request") {
            contentType(ContentType.Application.Json)
            setBody(OtpRequestBody(phoneE164, channel.api))
        }.body()
    }

    suspend fun verifyOtp(phoneE164: String, code: String): OtpVerified = call {
        http.client.post("auth/otp/verify") {
            contentType(ContentType.Application.Json)
            setBody(OtpVerifyBody(phoneE164, code))
        }.body()
    }

    /** PATCH /me {name}. Needs the tokens just stored by SessionManager.signIn. */
    suspend fun updateName(name: String) {
        call {
            http.client.patch("me") {
                contentType(ContentType.Application.Json)
                setBody(NameBody(name))
            }
        }
    }

    /**
     * Like core's apiCall, but keeps `retryAfter` and `attemptsLeft` that the OTP errors carry,
     * and tells "no internet" apart from server errors.
     */
    private suspend fun <T> call(block: suspend () -> T): T = try {
        block()
    } catch (e: CancellationException) {
        throw e
    } catch (e: ResponseException) {
        throw parseError(e.response.status.value, runCatching { e.response.bodyAsText() }.getOrNull())
    } catch (e: IOException) {
        throw AuthNetworkException(e)
    }
}

/** Reads `{ code, retryAfter?, attemptsLeft? }` from an API error body. */
internal fun parseError(status: Int, body: String?): AuthApiException {
    val json = body?.let { runCatching { SifteJson.parseToJsonElement(it).jsonObject }.getOrNull() }
    fun int(key: String) = json?.get(key)?.let { runCatching { it.jsonPrimitive.intOrNull }.getOrNull() }
    val code = json?.get("code")?.let { runCatching { it.jsonPrimitive.content }.getOrNull() } ?: "unknown"
    return AuthApiException(status, code, retryAfter = int("retryAfter"), attemptsLeft = int("attemptsLeft"))
}
