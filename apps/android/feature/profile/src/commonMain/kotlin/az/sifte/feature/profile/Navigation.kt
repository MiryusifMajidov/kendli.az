package az.sifte.feature.profile

import az.sifte.feature.profile.res.*
import androidx.compose.runtime.Composable
import org.jetbrains.compose.resources.stringResource
import androidx.navigation.NavController
import androidx.navigation.NavGraphBuilder
import androidx.navigation.compose.composable
import androidx.navigation.toRoute
import az.sifte.core.navigation.EditListingRoute
import az.sifte.core.navigation.MyListingStatsRoute
import az.sifte.core.navigation.ProfileRoute
import az.sifte.core.navigation.PromoteRoute
import az.sifte.core.navigation.SavedListingsRoute
import az.sifte.core.navigation.SettingsRoute
import az.sifte.core.navigation.VerifyRoute
import az.sifte.core.network.SifteHttp
import az.sifte.core.network.absolute
import az.sifte.core.ui.RequireSignIn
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
        val http: SifteHttp = get()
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
    RequireSignIn(nav, stringResource(Res.string.profile_signin_reason), content)
