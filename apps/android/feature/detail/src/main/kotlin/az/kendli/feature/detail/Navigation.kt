package az.kendli.feature.detail

import androidx.navigation.NavController
import androidx.navigation.NavGraphBuilder
import androidx.navigation.compose.composable
import az.kendli.core.navigation.ListingRoute
import az.kendli.core.navigation.ReportRoute
import az.kendli.core.navigation.SellerRoute
import az.kendli.feature.detail.data.DetailApi
import org.koin.core.module.Module
import org.koin.core.module.dsl.singleOf
import org.koin.core.module.dsl.viewModelOf
import org.koin.dsl.module

/** Koin bindings of this feature (view models, API classes). */
val detailModule: Module = module {
    singleOf(::DetailApi)
    viewModelOf(::ListingViewModel)
    viewModelOf(::SellerViewModel)
    viewModelOf(::ReportViewModel)
}

/** Listing page, seller page and the report form. Route arguments reach the view models through SavedStateHandle. */
fun NavGraphBuilder.detailGraph(nav: NavController) {
    composable<ListingRoute> { ListingScreen(nav) }
    composable<SellerRoute> { SellerScreen(nav) }
    composable<ReportRoute> { ReportScreen(nav) }
}
