package az.kendli.feature.auth

import androidx.navigation.NavController
import androidx.navigation.NavGraphBuilder
import androidx.navigation.compose.composable
import az.kendli.core.navigation.LoginRoute
import org.koin.core.module.Module
import org.koin.core.module.dsl.singleOf
import org.koin.core.module.dsl.viewModelOf
import org.koin.dsl.module

/** Koin bindings of this feature (view models, API classes). */
val authModule: Module = module {
    singleOf(::AuthApi)
    viewModelOf(::LoginViewModel)
}

/** Registers this feature's screens. */
fun NavGraphBuilder.authGraph(nav: NavController) {
    composable<LoginRoute> { entry ->
        // Only pop while this screen is on top, so a double tap or a re-run effect cannot close the screen below.
        LoginScreen(onClose = { if (nav.currentBackStackEntry?.id == entry.id) nav.popBackStack() })
    }
}
