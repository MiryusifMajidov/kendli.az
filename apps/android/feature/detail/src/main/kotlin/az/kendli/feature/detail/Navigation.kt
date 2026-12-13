package az.kendli.feature.detail

import androidx.navigation.NavController
import androidx.navigation.NavGraphBuilder
import androidx.navigation.compose.composable
import az.kendli.core.ui.MessageState
import org.koin.core.module.Module
import org.koin.dsl.module
import az.kendli.core.navigation.ListingRoute
import az.kendli.core.navigation.SellerRoute
import az.kendli.core.navigation.ReportRoute

/** Koin bindings of this feature (view models, API classes). */
val detailModule: Module = module { }

/** Registers this feature's screens. Placeholder until the feature is built. */
fun NavGraphBuilder.detailGraph(nav: NavController) {
    composable<ListingRoute> { MessageState("ListingRoute") }
    composable<SellerRoute> { MessageState("SellerRoute") }
    composable<ReportRoute> { MessageState("ReportRoute") }
}
