package az.kendli.feature.profile

import androidx.compose.runtime.Composable
import androidx.compose.ui.res.stringResource
import androidx.navigation.NavController
import androidx.navigation.NavGraphBuilder
import androidx.navigation.compose.composable
import androidx.navigation.toRoute
import az.kendli.core.navigation.EditListingRoute
import az.kendli.core.navigation.MyListingStatsRoute
import az.kendli.core.navigation.ProfileRoute
import az.kendli.core.navigation.PromoteRoute
import az.kendli.core.navigation.SavedListingsRoute
import az.kendli.core.navigation.SettingsRoute
import az.kendli.core.navigation.VerifyRoute
import az.kendli.core.network.KendliHttp
import az.kendli.core.network.absolute
import az.kendli.core.ui.RequireSignIn
import org.koin.core.module.Module
import org.koin.core.module.dsl.singleOf
import org.koin.core.module.dsl.viewModel
import org.koin.core.module.dsl.viewModelOf
import org.koin.dsl.module

/** Koin bindings of this feature (view models, API classes). */
val profileModule: Module = module {
    singleOf(::ProfileApi)
    viewModelOf(::ProfileViewModel)
    viewModelOf(::SettingsViewModel)
    viewModelOf(::VerifyViewModel)
    // Edit and Promote read their listing id from the route in SavedStateHandle and keep their form there.
    viewModelOf(::EditListingViewModel)
    viewModel {
        val http: KendliHttp = get()
        PromoteViewModel(get(), get()) { url -> http.absolute(url) ?: url }
    }
    viewModel { (listingId: String) -> StatsViewModel(listingId, get()) }
    viewModel { (kind: String) -> SavedListingsViewModel(kind, get()) }
}

/** Registers this feature's screens. Every screen except the tab and Settings needs an account. */
fun NavGraphBuilder.profileGraph(nav: NavController) {
    composable<ProfileRoute> { ProfileScreen(nav) }
    composable<MyListingStatsRoute> { entry ->
        val listingId = entry.toRoute<MyListingStatsRoute>().listingId
        SignedIn(nav) { StatsScreen(nav, listingId) }
    }
    composable<EditListingRoute> { SignedIn(nav) { EditListingScreen(nav) } }
    composable<PromoteRoute> { SignedIn(nav) { PromoteScreen(nav) } }
    composable<SettingsRoute> { SettingsScreen(nav) }
    composable<VerifyRoute> { SignedIn(nav) { VerifyScreen(nav) } }
    composable<SavedListingsRoute> { entry ->
        val kind = entry.toRoute<SavedListingsRoute>().kind
        SignedIn(nav) { SavedListingsScreen(nav, kind) }
    }
}

@Composable
private fun SignedIn(nav: NavController, content: @Composable () -> Unit) =
    RequireSignIn(nav, stringResource(R.string.profile_signin_reason), content)
