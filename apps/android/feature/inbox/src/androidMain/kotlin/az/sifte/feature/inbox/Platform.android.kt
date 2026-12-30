package az.sifte.feature.inbox

import az.sifte.core.network.ClientApp
import az.sifte.core.network.SifteHttp
import az.sifte.core.network.origin
import az.sifte.feature.inbox.data.AndroidChatSocket
import az.sifte.feature.inbox.data.ChatSocket
import org.koin.core.module.Module
import org.koin.dsl.module

internal actual val inboxPlatformModule: Module = module {
    factory<ChatSocket> { AndroidChatSocket(get<SifteHttp>().origin(), get<ClientApp>().headers) }
}
