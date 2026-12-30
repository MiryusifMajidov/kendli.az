package az.sifte.ios

import androidx.compose.foundation.background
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
import androidx.compose.ui.text.style.TextOverflow
import androidx.navigation.NavDestination.Companion.hasRoute
import androidx.navigation.NavGraph.Companion.findStartDestination
import androidx.navigation.compose.NavHost
import androidx.navigation.compose.currentBackStackEntryAsState
import androidx.navigation.compose.rememberNavController
import az.sifte.core.designsystem.SifteColors
import az.sifte.core.navigation.FeedRoute
import az.sifte.core.navigation.PostRoute
import az.sifte.core.navigation.InboxRoute
import az.sifte.core.navigation.LoginRoute
import az.sifte.core.navigation.SettingsRoute
import az.sifte.core.navigation.SearchRoute
import az.sifte.core.navigation.BrowseMapRoute
import az.sifte.core.navigation.ListingRoute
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
import az.sifte.ios.res.Res
import az.sifte.ios.res.tab_home
import az.sifte.ios.res.tab_land
import az.sifte.ios.res.tab_market
import az.sifte.ios.res.tab_profile
import az.sifte.ios.res.tab_services
import kotlin.reflect.KClass
import org.jetbrains.compose.resources.StringResource
import org.jetbrains.compose.resources.stringResource

private data class Tab(val route: Any, val type: KClass<*>, val label: StringResource, val icon: ImageVector)

private val TABS = listOf(
    Tab(FeedRoute, FeedRoute::class, Res.string.tab_home, Icons.Outlined.Home),
    Tab(LandMachineryRoute, LandMachineryRoute::class, Res.string.tab_land, Icons.Outlined.Agriculture),
    Tab(MarketRoute, MarketRoute::class, Res.string.tab_market, Icons.Outlined.ShoppingBasket),
    Tab(ServicesRoute, ServicesRoute::class, Res.string.tab_services, Icons.Outlined.Handyman),
    Tab(ProfileRoute, ProfileRoute::class, Res.string.tab_profile, Icons.Outlined.Person),
)

/** The same screens and tabs as on Android; every other screen opens full-screen above the tabs. */
@Composable
internal fun IosApp(openScreen: String?, onDarkScreen: (Boolean) -> Unit) {
    val nav = rememberNavController()
    val entry by nav.currentBackStackEntryAsState()
    val destination = entry?.destination
    val onFeed = destination?.hasRoute(FeedRoute::class) == true
    val onTab = destination != null && TABS.any { destination.hasRoute(it.type) }
    LaunchedEffect(openScreen, destination == null) {
        if (destination != null) openScreen?.let(::routeFor)?.let { nav.navigate(it) }
    }
    // Until the first screen is known it is the feed that is about to open.
    LaunchedEffect(onFeed, destination == null) { onDarkScreen(onFeed || destination == null) }
    Scaffold(
        containerColor = if (onFeed) Color.Black else MaterialTheme.colorScheme.background,
        // Only on the tabs, so never over signing in, posting or a chat.
        snackbarHost = { if (onTab) UpdateNote() },
        bottomBar = {
            if (onTab) {
                NavigationBar(containerColor = if (onFeed) Color.Black else Color.White) {
                    val active = if (onFeed) Color.White else SifteColors.Field
                    val idle = if (onFeed) Color(0xB3FFFFFF) else SifteColors.Muted
                    TABS.forEach { tab ->
                        NavigationBarItem(
                            selected = destination.hasRoute(tab.type),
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
                                selectedIconColor = active,
                                selectedTextColor = active,
                                indicatorColor = if (onFeed) Color(0x33FFFFFF) else SifteColors.FieldSoft,
                                unselectedIconColor = idle,
                                unselectedTextColor = idle,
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

/** "listing:<id>", "map:market", "search:traktor", or the name of a screen. */
private fun routeFor(screen: String): Any? {
    val argument = screen.substringAfter(':', "")
    return when (screen.substringBefore(':')) {
        "listing" -> ListingRoute(argument)
        "map" -> BrowseMapRoute(argument.ifEmpty { null })
        "search" -> SearchRoute(argument)
        "land" -> LandMachineryRoute
        "market" -> MarketRoute
        "services" -> ServicesRoute
        "profile" -> ProfileRoute
        "settings" -> SettingsRoute
        "login" -> LoginRoute
        "inbox" -> InboxRoute()
        "post" -> PostRoute
        else -> null
    }
}
