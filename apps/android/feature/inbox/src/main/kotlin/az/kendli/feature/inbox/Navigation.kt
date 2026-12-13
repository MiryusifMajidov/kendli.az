package az.kendli.feature.inbox

import androidx.navigation.NavController
import androidx.navigation.NavGraphBuilder
import androidx.navigation.compose.composable
import az.kendli.core.navigation.ChatRoute
import az.kendli.core.navigation.InboxRoute
import az.kendli.core.network.KendliHttp
import az.kendli.core.network.origin
import az.kendli.feature.inbox.data.ChatSocket
import az.kendli.feature.inbox.data.InboxApi
import az.kendli.feature.inbox.ui.ChatScreen
import az.kendli.feature.inbox.ui.ChatViewModel
import az.kendli.feature.inbox.ui.InboxScreen
import az.kendli.feature.inbox.ui.InboxViewModel
import org.koin.core.module.Module
import org.koin.core.module.dsl.singleOf
import org.koin.core.module.dsl.viewModelOf
import org.koin.dsl.module

/** Koin bindings of this feature (view models, API classes). */
val inboxModule: Module = module {
    singleOf(::InboxApi)
    // One socket per open chat screen; the view model closes it.
    factory { ChatSocket(get<KendliHttp>().origin()) }
    viewModelOf(::InboxViewModel)
    viewModelOf(::ChatViewModel)
}

/** Registers this feature's screens: Gələnlər (messages + notifications) and one chat. */
fun NavGraphBuilder.inboxGraph(nav: NavController) {
    composable<InboxRoute> { InboxScreen(nav) }
    composable<ChatRoute> { ChatScreen(nav) }
}
