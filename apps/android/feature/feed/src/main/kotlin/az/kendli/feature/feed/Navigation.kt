package az.kendli.feature.feed

import androidx.navigation.NavController
import androidx.navigation.NavGraphBuilder
import androidx.navigation.compose.composable
import az.kendli.core.navigation.FeedRoute
import az.kendli.feature.feed.data.FeedApi
import org.koin.core.module.Module
import org.koin.core.module.dsl.singleOf
import org.koin.core.module.dsl.viewModelOf
import org.koin.dsl.module

/** Koin bindings of this feature (view models, API classes). */
val feedModule: Module = module {
    singleOf(::FeedApi)
    singleOf(::SeenListings)
    viewModelOf(::FeedViewModel)
}

/** Registers this feature's screens. */
fun NavGraphBuilder.feedGraph(nav: NavController) {
    composable<FeedRoute> { FeedScreen(nav) }
}
