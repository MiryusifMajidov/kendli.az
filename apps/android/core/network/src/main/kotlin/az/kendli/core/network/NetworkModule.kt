package az.kendli.core.network

import org.koin.android.ext.koin.androidContext
import org.koin.core.module.Module
import org.koin.dsl.module

fun networkModule(baseUrl: String): Module = module {
    single<TokenStore> { EncryptedTokenStore(androidContext()) }
    single { SessionManager(get()) }
    single { KendliHttp(baseUrl, get()) }
    single { KendliApi(get()) }
    single { AppPrefs(androidContext()) }
}
