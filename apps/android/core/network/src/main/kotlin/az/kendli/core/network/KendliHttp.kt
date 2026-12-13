package az.kendli.core.network

import io.ktor.client.HttpClient
import io.ktor.client.call.body
import io.ktor.client.engine.okhttp.OkHttp
import io.ktor.client.plugins.HttpTimeout
import io.ktor.client.plugins.ResponseException
import io.ktor.client.plugins.auth.Auth
import io.ktor.client.plugins.auth.providers.BearerTokens
import io.ktor.client.plugins.auth.providers.bearer
import io.ktor.client.plugins.contentnegotiation.ContentNegotiation
import io.ktor.client.plugins.defaultRequest
import io.ktor.client.request.post
import io.ktor.client.request.setBody
import io.ktor.client.statement.bodyAsText
import io.ktor.http.ContentType
import io.ktor.http.contentType
import io.ktor.serialization.kotlinx.json.json
import kotlinx.serialization.Serializable
import kotlinx.serialization.json.Json
import kotlinx.serialization.json.jsonObject
import kotlinx.serialization.json.jsonPrimitive

val KendliJson = Json { ignoreUnknownKeys = true; explicitNulls = false; encodeDefaults = true }

@Serializable private data class RefreshBody(val refreshToken: String)
@Serializable private data class TokenResponse(val accessToken: String, val refreshToken: String)

/**
 * The one configured HTTP client. Feature modules write their own small API classes on top of it.
 * Bearer tokens are attached automatically and refreshed on 401; a failed refresh signs the user out.
 */
class KendliHttp(val baseUrl: String, private val session: SessionManager) {
    val client: HttpClient = HttpClient(OkHttp) {
        expectSuccess = true
        install(ContentNegotiation) { json(KendliJson) }
        install(HttpTimeout) { requestTimeoutMillis = 20_000; connectTimeoutMillis = 10_000 }
        install(Auth) {
            bearer {
                loadTokens { session.tokens()?.let { BearerTokens(it.accessToken, it.refreshToken) } }
                refreshTokens {
                    val refresh = oldTokens?.refreshToken ?: return@refreshTokens null
                    runCatching {
                        client.post("auth/refresh") {
                            markAsRefreshTokenRequest()
                            contentType(ContentType.Application.Json)
                            setBody(RefreshBody(refresh))
                        }.body<TokenResponse>()
                    }.fold(
                        onSuccess = { t -> session.signIn(Tokens(t.accessToken, t.refreshToken)); BearerTokens(t.accessToken, t.refreshToken) },
                        onFailure = { session.signOut(); null },
                    )
                }
                sendWithoutRequest { request -> !request.url.toString().contains("/auth/") }
            }
        }
        defaultRequest { url(baseUrl.trimEnd('/') + "/") }
    }
}

/** API error with the server's `code`, e.g. otp_invalid, so screens can show a friendly message. */
class ApiException(val status: Int, val code: String) : Exception("$status $code")

/** Runs a request and turns HTTP errors into [ApiException] with the API's error code. */
suspend fun <T> apiCall(block: suspend () -> T): T = try {
    block()
} catch (e: ResponseException) {
    val code = runCatching { KendliJson.parseToJsonElement(e.response.bodyAsText()).jsonObject["code"]?.jsonPrimitive?.content }.getOrNull()
    throw ApiException(e.response.status.value, code ?: "unknown")
}

/** "http://host/api" → "http://host": media paths from the API ("/media/...") are relative to this. */
fun KendliHttp.origin(): String = baseUrl.substringBefore("/api").trimEnd('/')

/** Makes a site-relative media path absolute, leaves full URLs alone. */
fun KendliHttp.absolute(url: String?): String? = when {
    url.isNullOrBlank() -> null
    url.startsWith("/") -> origin() + url
    else -> url
}
