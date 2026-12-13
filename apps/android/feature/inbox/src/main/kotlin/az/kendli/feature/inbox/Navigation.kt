package az.kendli.feature.inbox

import androidx.navigation.NavController
import androidx.navigation.NavGraphBuilder
import androidx.navigation.compose.composable
import az.kendli.core.ui.MessageState
import org.koin.core.module.Module
import org.koin.dsl.module
import az.kendli.core.navigation.InboxRoute
import az.kendli.core.navigation.ChatRoute

/** Koin bindings of this feature (view models, API classes). */
val inboxModule: Module = module { }

/** Registers this feature's screens. Placeholder until the feature is built. */
fun NavGraphBuilder.inboxGraph(nav: NavController) {
    composable<InboxRoute> { MessageState("InboxRoute") }
    composable<ChatRoute> { MessageState("ChatRoute") }
}
