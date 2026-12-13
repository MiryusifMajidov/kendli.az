package az.kendli.feature.post

import androidx.navigation.NavController
import androidx.navigation.NavGraphBuilder
import androidx.navigation.compose.composable
import az.kendli.core.ui.MessageState
import org.koin.core.module.Module
import org.koin.dsl.module
import az.kendli.core.navigation.PostRoute
import az.kendli.core.navigation.PostDoneRoute

/** Koin bindings of this feature (view models, API classes). */
val postModule: Module = module { }

/** Registers this feature's screens. Placeholder until the feature is built. */
fun NavGraphBuilder.postGraph(nav: NavController) {
    composable<PostRoute> { MessageState("PostRoute") }
    composable<PostDoneRoute> { MessageState("PostDoneRoute") }
}
