package az.sifte.core.network

import kotlinx.coroutines.NonCancellable
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.flow.asStateFlow
import kotlinx.coroutines.sync.Mutex
import kotlinx.coroutines.sync.withLock
import kotlinx.coroutines.withContext

/** Signed-in state the UI observes. The HTTP client updates it when a refresh fails (forced logout). */
class SessionManager(private val store: TokenStore) {
    private val lock = Mutex()
    private val _signedIn = MutableStateFlow<Boolean?>(null)
    val signedIn: StateFlow<Boolean?> = _signedIn.asStateFlow()

    /** Runs before a sign-out while requests still carry the account's token, e.g. to stop its push notifications. */
    var beforeSignOut: suspend () -> Unit = {}

    suspend fun restore() { _signedIn.value = store.read() != null }
    suspend fun tokens(): Tokens? = store.read()
    suspend fun signIn(tokens: Tokens) = lock.withLock { save(tokens) }

    /**
     * [revoke] ends the refresh token on the server. Both it and [beforeSignOut] are best effort: the user leaves anyway,
     * also when the screen that asked for it is closed meanwhile.
     */
    suspend fun signOut(revoke: suspend (refreshToken: String) -> Unit = {}) = withContext(NonCancellable) {
        runCatching { beforeSignOut() }
        store.read()?.let { runCatching { revoke(it.refreshToken) } }
        lock.withLock { save(null) }
    }

    /**
     * Applies the result of refreshing [used]: the new tokens, or null when the server rejected it. Ignored if the
     * user signed out or changed account while the refresh was running. Returns the tokens that are now valid.
     */
    internal suspend fun refreshed(used: Tokens, result: Tokens?): Tokens? = lock.withLock {
        val current = store.read()
        if (current?.refreshToken != used.refreshToken) return@withLock current
        save(result)
        result
    }

    private suspend fun save(tokens: Tokens?) { store.write(tokens); _signedIn.value = tokens != null }
}
