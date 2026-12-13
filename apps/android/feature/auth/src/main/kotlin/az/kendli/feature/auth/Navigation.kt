package az.kendli.feature.auth

import androidx.navigation.NavController
import androidx.navigation.NavGraphBuilder
import androidx.navigation.compose.composable
import az.kendli.core.ui.MessageState
import org.koin.core.module.Module
import org.koin.dsl.module
import az.kendli.core.navigation.LoginRoute

/** Koin bindings of this feature (view models, API classes). */
val authModule: Module = module { }

/** Registers this feature's screens. Placeholder until the feature is built. */
fun NavGraphBuilder.authGraph(nav: NavController) {
    composable<LoginRoute> { MessageState("LoginRoute") }
}
