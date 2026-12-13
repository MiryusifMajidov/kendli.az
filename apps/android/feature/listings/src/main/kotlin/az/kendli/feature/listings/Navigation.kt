package az.kendli.feature.listings

import androidx.navigation.NavController
import androidx.navigation.NavGraphBuilder
import androidx.navigation.compose.composable
import az.kendli.core.ui.MessageState
import org.koin.core.module.Module
import org.koin.dsl.module
import az.kendli.core.navigation.LandMachineryRoute
import az.kendli.core.navigation.MarketRoute
import az.kendli.core.navigation.ServicesRoute
import az.kendli.core.navigation.BrowseMapRoute
import az.kendli.core.navigation.SavedSearchesRoute

/** Koin bindings of this feature (view models, API classes). */
val listingsModule: Module = module { }

/** Registers this feature's screens. Placeholder until the feature is built. */
fun NavGraphBuilder.browseGraph(nav: NavController) {
    composable<LandMachineryRoute> { MessageState("LandMachineryRoute") }
    composable<MarketRoute> { MessageState("MarketRoute") }
    composable<ServicesRoute> { MessageState("ServicesRoute") }
    composable<BrowseMapRoute> { MessageState("BrowseMapRoute") }
    composable<SavedSearchesRoute> { MessageState("SavedSearchesRoute") }
}
