package az.sifte.core.network

import io.ktor.client.HttpClient
import io.ktor.client.call.body
import io.ktor.client.engine.HttpClientEngine
import io.ktor.client.plugins.HttpTimeout
import io.ktor.client.plugins.ResponseException
import io.ktor.client.plugins.auth.Auth
import io.ktor.client.plugins.auth.providers.BearerTokens
import io.ktor.client.plugins.auth.providers.bearer
import io.ktor.client.plugins.contentnegotiation.ContentNegotiation
import io.ktor.client.plugins.defaultRequest
import io.ktor.client.request.post
import io.ktor.client.request.setBody
import io.ktor.client.statement.request
import io.ktor.client.statement.bodyAsText
import io.ktor.http.ContentType
import io.ktor.http.HttpHeaders
import io.ktor.http.contentType
import io.ktor.serialization.kotlinx.json.json
import kotlinx.coroutines.sync.Mutex
import kotlinx.coroutines.sync.withLock
import kotlinx.serialization.Serializable
import kotlinx.serialization.json.Json
import kotlinx.serialization.json.jsonObject
import kotlinx.serialization.json.jsonPrimitive

val SifteJson = Json { ignoreUnknownKeys = true; explicitNulls = false; encodeDefaults = true }

@Serializable private data class RefreshBody(val refreshToken: String)
@Serializable private data class TokenResponse(val accessToken: String, val refreshToken: String)

/**
 * The one configured HTTP client. Feature modules write their own small API classes on top of it.
 * Bearer tokens are attached automatically and refreshed on 401. Only the server rejecting the refresh token signs
 * the user out; a network error or a server fault during the refresh fails the request and keeps the session.
 */
class SifteHttp internal constructor(val baseUrl: String, private val session: SessionManager, app: ClientApp, engine: HttpClientEngine) {
    constructor(baseUrl: String, session: SessionManager, app: ClientApp) : this(baseUrl, session, app, platformEngine())

    private val refreshLock = Mutex()

    val client: HttpClient = HttpClient(engine) {
        expectSuccess = true
        install(ContentNegotiation) { json(SifteJson) }
        install(HttpTimeout) { requestTimeoutMillis = 20_000; connectTimeoutMillis = 10_000 }
        install(Auth) {
            bearer {
                // SessionManager is the only place tokens live. Ktor's own copy would outlive a sign-out, and the
                // next account would send requests as the previous one.
                cacheTokens = false
                // Closing the screen must not drop the new tokens after the server has issued them.
                nonCancellableRefresh = true
                loadTokens { session.tokens()?.toBearer() }
                refreshTokens {
                    refreshLock.withLock {
                        val current = session.tokens() ?: return@refreshTokens null
                        // Another request refreshed, or the user signed in, after this one was sent.
                        if (response.request.headers[HttpHeaders.Authorization] != "Bearer ${current.accessToken}") {
                            return@refreshTokens current.toBearer()
                        }
                        val result = try {
                            client.post("auth/refresh") {
                                markAsRefreshTokenRequest()
                                contentType(ContentType.Application.Json)
                                setBody(RefreshBody(current.refreshToken))
                            }.body<TokenResponse>().let { Tokens(it.accessToken, it.refreshToken) }
                        } catch (e: ResponseException) {
                            if (e.response.status.value !in REFRESH_REJECTED) throw e
                            null
                        }
                        session.refreshed(current, result)?.toBearer()
                    }
                }
                // Of the auth endpoints only the one that ends every session needs to know who is asking.
                sendWithoutRequest { request -> request.url.toString().let { "/auth/" !in it || it.endsWith("/auth/logout-all") } }
            }
        }
        install(clientHeaders(app, baseUrl))
        defaultRequest { url(baseUrl.trimEnd('/') + "/") }
    }
}

/** 400 = malformed token, 401 = unknown, expired or closed account. Anything else may work on the next try. */
private val REFRESH_REJECTED = setOf(400, 401)

private fun Tokens.toBearer() = BearerTokens(accessToken, refreshToken)

/** API error with the server's `code`, e.g. otp_invalid, so screens can show a friendly message. */
class ApiException(val status: Int, val code: String) : Exception("$status $code")

/** Runs a request and turns HTTP errors into [ApiException] with the API's error code. */
suspend fun <T> apiCall(block: suspend () -> T): T = try {
    block()
} catch (e: ResponseException) {
    val code = runCatching { SifteJson.parseToJsonElement(e.response.bodyAsText()).jsonObject["code"]?.jsonPrimitive?.content }.getOrNull()
    throw ApiException(e.response.status.value, code ?: "unknown")
}

/** "http://host/api" → "http://host": media paths from the API ("/media/...") are relative to this. */
fun SifteHttp.origin(): String = baseUrl.substringBefore("/api").trimEnd('/')

/** Makes a site-relative media path absolute, leaves full URLs alone. */
fun SifteHttp.absolute(url: String?): String? = when {
    url.isNullOrBlank() -> null
    url.startsWith("/") -> origin() + url
    else -> url
}
