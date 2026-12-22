package az.sifte.core.network

import io.ktor.client.engine.HttpClientEngine
import org.koin.core.module.Module
import org.koin.dsl.module

/** Token storage and preferences live in different places on each platform. */
internal expect val platformModule: Module

internal expect fun platformEngine(): HttpClientEngine

fun networkModule(baseUrl: String): Module = module {
    includes(platformModule)
    single { SessionManager(get()) }
    single { SifteHttp(baseUrl, get()) }
    single { AppConfig(get()) }
    single { SifteApi(get()) }
}
