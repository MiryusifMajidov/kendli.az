package az.kendli.feature.listings

import androidx.navigation.NavController
import androidx.navigation.NavGraphBuilder
import androidx.navigation.compose.composable
import az.kendli.core.navigation.BrowseMapRoute
import az.kendli.core.navigation.LandMachineryRoute
import az.kendli.core.navigation.MarketRoute
import az.kendli.core.navigation.SavedSearchesRoute
import az.kendli.core.navigation.ServicesRoute
import org.koin.core.module.Module
import org.koin.core.module.dsl.singleOf
import org.koin.core.module.dsl.viewModel
import org.koin.core.module.dsl.viewModelOf
import org.koin.dsl.module

/** Koin bindings of this feature (view models, API classes). */
val listingsModule: Module = module {
    singleOf(::ListingsApi)
    singleOf(::BrowseLauncher)
    viewModel { (tab: BrowseTab) -> BrowseViewModel(tab, get(), get(), get(), get()) }
    viewModelOf(::BrowseMapViewModel)
    viewModelOf(::SavedSearchesViewModel)
}

/** Registers the browse tabs, the map and the saved searches. */
fun NavGraphBuilder.browseGraph(nav: NavController) {
    composable<LandMachineryRoute> { BrowseRoute(BrowseTab.LandMachinery, nav) }
    composable<MarketRoute> { BrowseRoute(BrowseTab.Market, nav) }
    composable<ServicesRoute> { BrowseRoute(BrowseTab.Services, nav) }
    composable<BrowseMapRoute> { BrowseMapScreen(nav) }
    composable<SavedSearchesRoute> { SavedSearchesScreen(nav) }
}
