package az.sifte.core.network

import io.ktor.client.engine.HttpClientEngine
import org.koin.core.module.Module
import org.koin.dsl.module

/** Token storage and preferences live in different places on each platform. */
internal expect val platformModule: Module

internal expect fun platformEngine(): HttpClientEngine

fun networkModule(baseUrl: String, app: ClientApp): Module = module {
    includes(platformModule)
    single { SessionManager(get()) }
    single { app }
    single { SifteHttp(baseUrl, get(), get<ClientApp>()) }
    single { AppConfig(get()) }
    single { AppUpdates(get(), get(), get()) }
    single { SifteApi(get()) }
}
