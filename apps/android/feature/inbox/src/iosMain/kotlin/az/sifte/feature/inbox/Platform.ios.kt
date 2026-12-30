package az.sifte.feature.inbox

import az.sifte.core.network.ClientApp
import az.sifte.core.network.SifteHttp
import az.sifte.core.network.origin
import az.sifte.feature.inbox.data.ChatSocket
import az.sifte.feature.inbox.data.KtorChatSocket
import io.ktor.client.engine.darwin.Darwin
import org.koin.core.module.Module
import org.koin.dsl.module

internal actual val inboxPlatformModule: Module = module {
    factory<ChatSocket> { KtorChatSocket(get<SifteHttp>().origin(), get<ClientApp>().headers, Darwin.create()) }
}
