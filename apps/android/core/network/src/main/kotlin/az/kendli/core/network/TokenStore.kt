package az.kendli.core.network

import android.content.Context
import android.util.Base64
import androidx.datastore.preferences.core.edit
import androidx.datastore.preferences.core.stringPreferencesKey
import androidx.datastore.preferences.preferencesDataStore
import com.google.crypto.tink.Aead
import com.google.crypto.tink.KeyTemplates
import com.google.crypto.tink.RegistryConfiguration
import com.google.crypto.tink.aead.AeadConfig
import com.google.crypto.tink.integration.android.AndroidKeysetManager
import kotlinx.coroutines.flow.first
import kotlinx.serialization.Serializable
import kotlinx.serialization.json.Json

@Serializable
data class Tokens(val accessToken: String, val refreshToken: String)

interface TokenStore {
    suspend fun read(): Tokens?
    suspend fun write(tokens: Tokens?)
}

private val Context.authStore by preferencesDataStore(name = "auth")
private val TOKENS = stringPreferencesKey("tokens")

/** Tokens encrypted with a Tink AEAD key that lives in the Android Keystore, persisted in DataStore. */
class EncryptedTokenStore(private val context: Context) : TokenStore {
    private val aead: Aead by lazy {
        AeadConfig.register()
        AndroidKeysetManager.Builder()
            .withSharedPref(context, "kendli_keyset", "kendli_keyset_prefs")
            .withKeyTemplate(KeyTemplates.get("AES256_GCM"))
            .withMasterKeyUri("android-keystore://kendli_master_key")
            .build()
            .keysetHandle
            .getPrimitive(RegistryConfiguration.get(), Aead::class.java)
    }

    override suspend fun read(): Tokens? {
        val stored = context.authStore.data.first()[TOKENS] ?: return null
        return runCatching {
            val plain = aead.decrypt(Base64.decode(stored, Base64.NO_WRAP), ASSOCIATED)
            Json.decodeFromString<Tokens>(plain.decodeToString())
        }.getOrNull()
    }

    override suspend fun write(tokens: Tokens?) {
        context.authStore.edit { prefs ->
            if (tokens == null) prefs.remove(TOKENS)
            else prefs[TOKENS] = Base64.encodeToString(aead.encrypt(Json.encodeToString(tokens).encodeToByteArray(), ASSOCIATED), Base64.NO_WRAP)
        }
    }

    private companion object { val ASSOCIATED = "kendli-tokens".encodeToByteArray() }
}
