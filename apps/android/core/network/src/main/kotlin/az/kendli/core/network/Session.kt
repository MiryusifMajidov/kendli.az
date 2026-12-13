package az.kendli.core.network

import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.flow.asStateFlow

/** Signed-in state the UI observes. The HTTP client updates it when a refresh fails (forced logout). */
class SessionManager(private val store: TokenStore) {
    private val _signedIn = MutableStateFlow<Boolean?>(null)
    val signedIn: StateFlow<Boolean?> = _signedIn.asStateFlow()

    suspend fun restore() { _signedIn.value = store.read() != null }
    suspend fun tokens(): Tokens? = store.read()
    suspend fun signIn(tokens: Tokens) { store.write(tokens); _signedIn.value = true }
    suspend fun signOut() { store.write(null); _signedIn.value = false }
}
