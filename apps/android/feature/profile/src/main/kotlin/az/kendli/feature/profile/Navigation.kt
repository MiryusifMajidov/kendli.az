package az.kendli.feature.profile

import androidx.navigation.NavController
import androidx.navigation.NavGraphBuilder
import androidx.navigation.compose.composable
import az.kendli.core.ui.MessageState
import org.koin.core.module.Module
import org.koin.dsl.module
import az.kendli.core.navigation.ProfileRoute
import az.kendli.core.navigation.MyListingStatsRoute
import az.kendli.core.navigation.EditListingRoute
import az.kendli.core.navigation.PromoteRoute
import az.kendli.core.navigation.SettingsRoute
import az.kendli.core.navigation.VerifyRoute
import az.kendli.core.navigation.SavedListingsRoute

/** Koin bindings of this feature (view models, API classes). */
val profileModule: Module = module { }

/** Registers this feature's screens. Placeholder until the feature is built. */
fun NavGraphBuilder.profileGraph(nav: NavController) {
    composable<ProfileRoute> { MessageState("ProfileRoute") }
    composable<MyListingStatsRoute> { MessageState("MyListingStatsRoute") }
    composable<EditListingRoute> { MessageState("EditListingRoute") }
    composable<PromoteRoute> { MessageState("PromoteRoute") }
    composable<SettingsRoute> { MessageState("SettingsRoute") }
    composable<VerifyRoute> { MessageState("VerifyRoute") }
    composable<SavedListingsRoute> { MessageState("SavedListingsRoute") }
}
