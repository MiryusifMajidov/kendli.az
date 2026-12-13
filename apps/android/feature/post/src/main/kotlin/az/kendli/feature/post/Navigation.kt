package az.kendli.feature.post

import androidx.navigation.NavController
import androidx.navigation.NavGraphBuilder
import androidx.navigation.compose.composable
import androidx.navigation.toRoute
import az.kendli.core.navigation.PostDoneRoute
import az.kendli.core.navigation.PostRoute
import org.koin.core.module.Module
import org.koin.core.module.dsl.singleOf
import org.koin.core.module.dsl.viewModelOf
import org.koin.dsl.module

/** Koin bindings of this feature (view models, API classes). */
val postModule: Module = module {
    singleOf(::PostApi)
    singleOf(::PhotoProcessor)
    singleOf(::DeviceLocation)
    viewModelOf(::PostViewModel)
}

/** Registers this feature's screens. */
fun NavGraphBuilder.postGraph(nav: NavController) {
    composable<PostRoute> { PostRouteScreen(nav) }
    composable<PostDoneRoute> { entry -> PostDoneScreen(entry.toRoute<PostDoneRoute>().listingId, nav) }
}
