package az.sifte.core.network

import io.ktor.client.call.body
import io.ktor.client.request.get
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.flow.asStateFlow
import kotlinx.coroutines.sync.Mutex
import kotlinx.coroutines.sync.withLock
import kotlinx.serialization.Serializable
import kotlinx.serialization.json.JsonElement

/**
 * Ways to sign in. [googleClientId] is the OAuth web client id, [googleIosClientId] the one iPhones use; null = not
 * offered there. [apple] is for the iPhone app only.
 */
@Serializable data class LoginOptions(
    val googleClientId: String? = null,
    val phone: Boolean = false,
    val googleIosClientId: String? = null,
    val apple: Boolean = false,
)

/** The public Firebase values of the Android app. null in [ClientConfig]: this server sends no push notifications. */
@Serializable data class PushConfig(val projectId: String, val applicationId: String, val apiKey: String, val senderId: String)

/**
 * GET /config. The defaults are what the app assumes until the server has answered: nothing extra is offered.
 * [apps] is read by [AppUpdates], leniently: a mistake in it must not take the sign-in options down too.
 */
@Serializable data class ClientConfig(
    val login: LoginOptions = LoginOptions(),
    val promotions: Boolean = false,
    val push: PushConfig? = null,
    val apps: JsonElement? = null,
)

/** What this server offers, asked once per app run. A failed request is not remembered: the next [load] asks again. */
class AppConfig(private val http: SifteHttp) {
    private val lock = Mutex()
    private val _config = MutableStateFlow<ClientConfig?>(null)
    /** null until the server has answered. */
    val config: StateFlow<ClientConfig?> = _config.asStateFlow()

    /** [fresh] asks again even if the answer is known, e.g. after the server refused something it had offered. */
    suspend fun load(fresh: Boolean = false): ClientConfig {
        // A known answer never waits for somebody else's fresh request.
        if (!fresh) _config.value?.let { return it }
        return lock.withLock {
            _config.value?.takeIf { !fresh }
                ?: apiCall { http.client.get("config").body<ClientConfig>() }.also { _config.value = it }
        }
    }
}
