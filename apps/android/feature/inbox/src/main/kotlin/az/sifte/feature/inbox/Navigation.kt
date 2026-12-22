package az.sifte.feature.inbox

import androidx.navigation.NavController
import androidx.navigation.NavGraphBuilder
import androidx.navigation.compose.composable
import az.sifte.core.navigation.ChatRoute
import az.sifte.core.navigation.InboxRoute
import az.sifte.core.network.SifteHttp
import az.sifte.core.network.origin
import az.sifte.feature.inbox.data.ChatSocket
import az.sifte.feature.inbox.data.InboxApi
import az.sifte.feature.inbox.ui.ChatScreen
import az.sifte.feature.inbox.ui.ChatViewModel
import az.sifte.feature.inbox.ui.InboxScreen
import az.sifte.feature.inbox.ui.InboxViewModel
import org.koin.core.module.Module
import org.koin.core.module.dsl.singleOf
import org.koin.core.module.dsl.viewModelOf
import org.koin.dsl.module

/** Koin bindings of this feature (view models, API classes). */
val inboxModule: Module = module {
    singleOf(::InboxApi)
    // One socket per open chat screen; the view model closes it.
    factory { ChatSocket(get<SifteHttp>().origin()) }
    viewModelOf(::InboxViewModel)
    viewModelOf(::ChatViewModel)
}

/** Registers this feature's screens: Gələnlər (messages + notifications) and one chat. */
fun NavGraphBuilder.inboxGraph(nav: NavController) {
    composable<InboxRoute> { InboxScreen(nav) }
    composable<ChatRoute> { ChatScreen(nav) }
}
