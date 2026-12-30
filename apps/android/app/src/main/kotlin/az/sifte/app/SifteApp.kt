package az.sifte.app

import androidx.compose.foundation.layout.padding
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.outlined.Agriculture
import androidx.compose.material.icons.outlined.Handyman
import androidx.compose.material.icons.outlined.Home
import androidx.compose.material.icons.outlined.Person
import androidx.compose.material.icons.outlined.ShoppingBasket
import androidx.compose.material3.Icon
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.NavigationBar
import androidx.compose.material3.NavigationBarItem
import androidx.compose.material3.NavigationBarItemDefaults
import androidx.compose.material3.Scaffold
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.ui.Modifier
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.vector.ImageVector
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.text.style.TextOverflow
import androidx.navigation.NavController
import androidx.navigation.NavDestination
import androidx.navigation.NavDestination.Companion.hasRoute
import androidx.navigation.NavGraph.Companion.findStartDestination
import androidx.navigation.compose.NavHost
import androidx.navigation.compose.currentBackStackEntryAsState
import androidx.navigation.compose.rememberNavController
import androidx.navigation.toRoute
import az.sifte.core.designsystem.SifteColors
import az.sifte.core.navigation.FeedRoute
import az.sifte.core.navigation.LandMachineryRoute
import az.sifte.core.navigation.MarketRoute
import az.sifte.core.navigation.ProfileRoute
import az.sifte.core.navigation.ServicesRoute
import az.sifte.core.ui.UpdateNote
import az.sifte.feature.auth.authGraph
import az.sifte.feature.detail.detailGraph
import az.sifte.feature.feed.feedGraph
import az.sifte.feature.inbox.inboxGraph
import az.sifte.feature.listings.browseGraph
import az.sifte.feature.post.postGraph
import az.sifte.feature.profile.profileGraph
import kotlin.reflect.KClass

private data class Tab(val route: Any, val type: KClass<*>, val label: Int, val icon: ImageVector)

private val TABS = listOf(
    Tab(FeedRoute, FeedRoute::class, R.string.tab_home, Icons.Outlined.Home),
    Tab(LandMachineryRoute, LandMachineryRoute::class, R.string.tab_land, Icons.Outlined.Agriculture),
    Tab(MarketRoute, MarketRoute::class, R.string.tab_market, Icons.Outlined.ShoppingBasket),
    Tab(ServicesRoute, ServicesRoute::class, R.string.tab_services, Icons.Outlined.Handyman),
    Tab(ProfileRoute, ProfileRoute::class, R.string.tab_profile, Icons.Outlined.Person),
)

/** The same listing, seller or chat is already on top: opening it again would only add a second copy. */
private fun NavController.isShowing(route: Any): Boolean {
    val entry = currentBackStackEntry ?: return false
    return entry.destination.hasRoute(route::class) && runCatching { entry.toRoute<Any>(route::class) }.getOrNull() == route
}

private fun NavDestination?.isTab(): Boolean = this != null && TABS.any { hasRoute(it.type) }

/**
 * Five tabs at the bottom; every other screen opens full-screen above them. The feed bar is dark.
 * [requested]: a route from a link or a notification, opened as soon as the first screen is there; then [onOpened].
 * [onDarkScreen] says whether the status bar needs light icons.
 */
@Composable
internal fun SifteApp(requested: Any?, onOpened: () -> Unit, onDarkScreen: (Boolean) -> Unit) {
    val nav = rememberNavController()
    val entry by nav.currentBackStackEntryAsState()
    val destination = entry?.destination
    val onFeed = destination?.hasRoute(FeedRoute::class) == true
    // Until the first screen is known it is the feed that is about to open.
    LaunchedEffect(onFeed, destination == null) { onDarkScreen(onFeed || destination == null) }
    LaunchedEffect(requested, destination == null) {
        if (requested == null || destination == null) return@LaunchedEffect
        if (!nav.isShowing(requested)) nav.navigate(requested)
        onOpened()
    }
    PushEffects(entry)
    Scaffold(
        containerColor = if (onFeed) Color.Black else MaterialTheme.colorScheme.background,
        // Only on the tabs, so never over signing in, posting or a chat.
        snackbarHost = { if (destination.isTab()) UpdateNote() },
        bottomBar = {
            if (destination.isTab()) {
                NavigationBar(containerColor = if (onFeed) Color.Black else Color.White) {
                    TABS.forEach { tab ->
                        NavigationBarItem(
                            selected = destination?.hasRoute(tab.type) == true,
                            onClick = {
                                nav.navigate(tab.route) {
                                    popUpTo(nav.graph.findStartDestination().id) { saveState = true }
                                    launchSingleTop = true
                                    restoreState = true
                                }
                            },
                            icon = { Icon(tab.icon, contentDescription = null) },
                            label = { Text(stringResource(tab.label), maxLines = 1, overflow = TextOverflow.Ellipsis, style = MaterialTheme.typography.labelSmall) },
                            colors = NavigationBarItemDefaults.colors(
                                selectedIconColor = if (onFeed) Color.White else SifteColors.Field,
                                selectedTextColor = if (onFeed) Color.White else SifteColors.Field,
                                indicatorColor = if (onFeed) Color(0x33FFFFFF) else SifteColors.FieldSoft,
                                unselectedIconColor = if (onFeed) Color(0xB3FFFFFF) else SifteColors.Muted,
                                unselectedTextColor = if (onFeed) Color(0xB3FFFFFF) else SifteColors.Muted,
                            ),
                        )
                    }
                }
            }
        },
    ) { padding ->
        NavHost(nav, startDestination = FeedRoute, modifier = Modifier.padding(bottom = padding.calculateBottomPadding())) {
            feedGraph(nav)
            browseGraph(nav)
            detailGraph(nav)
            authGraph(nav)
            postGraph(nav)
            inboxGraph(nav)
            profileGraph(nav)
        }
    }
}
