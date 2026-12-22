package az.sifte.core.network

import android.content.Context
import androidx.datastore.preferences.preferencesDataStore
import io.ktor.client.engine.HttpClientEngine
import io.ktor.client.engine.okhttp.OkHttp
import org.koin.android.ext.koin.androidContext
import org.koin.core.module.Module
import org.koin.dsl.module

private val Context.prefsStore by preferencesDataStore(name = "prefs")

internal actual val platformModule: Module = module {
    single<TokenStore> { EncryptedTokenStore(androidContext()) }
    single { AppPrefs(androidContext().prefsStore) }
}

internal actual fun platformEngine(): HttpClientEngine = OkHttp.create()
