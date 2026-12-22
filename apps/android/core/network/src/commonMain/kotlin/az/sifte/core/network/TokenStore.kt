package az.sifte.core.network

import kotlinx.serialization.Serializable

@Serializable
data class Tokens(val accessToken: String, val refreshToken: String)

/** Keeps the tokens encrypted on the device: Android Keystore or the iOS keychain. */
interface TokenStore {
    suspend fun read(): Tokens?
    suspend fun write(tokens: Tokens?)
}
