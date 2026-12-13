package az.kendli.app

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
import androidx.compose.runtime.getValue
import androidx.compose.ui.Modifier
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.vector.ImageVector
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.text.style.TextOverflow
import androidx.navigation.NavDestination
import androidx.navigation.NavDestination.Companion.hasRoute
import androidx.navigation.NavGraph.Companion.findStartDestination
import androidx.navigation.compose.NavHost
import androidx.navigation.compose.currentBackStackEntryAsState
import androidx.navigation.compose.rememberNavController
import az.kendli.core.designsystem.KendliColors
import az.kendli.core.navigation.FeedRoute
import az.kendli.core.navigation.LandMachineryRoute
import az.kendli.core.navigation.MarketRoute
import az.kendli.core.navigation.ProfileRoute
import az.kendli.core.navigation.ServicesRoute
import az.kendli.feature.auth.authGraph
import az.kendli.feature.detail.detailGraph
import az.kendli.feature.feed.feedGraph
import az.kendli.feature.inbox.inboxGraph
import az.kendli.feature.listings.browseGraph
import az.kendli.feature.post.postGraph
import az.kendli.feature.profile.profileGraph
import kotlin.reflect.KClass

private data class Tab(val route: Any, val type: KClass<*>, val label: Int, val icon: ImageVector)

private val TABS = listOf(
    Tab(FeedRoute, FeedRoute::class, R.string.tab_home, Icons.Outlined.Home),
    Tab(LandMachineryRoute, LandMachineryRoute::class, R.string.tab_land, Icons.Outlined.Agriculture),
    Tab(MarketRoute, MarketRoute::class, R.string.tab_market, Icons.Outlined.ShoppingBasket),
    Tab(ServicesRoute, ServicesRoute::class, R.string.tab_services, Icons.Outlined.Handyman),
    Tab(ProfileRoute, ProfileRoute::class, R.string.tab_profile, Icons.Outlined.Person),
)

private fun NavDestination?.isTab(): Boolean = this != null && TABS.any { hasRoute(it.type) }

/** Five tabs at the bottom; every other screen opens full-screen above them. The feed bar is dark. */
@Composable
fun KendliApp() {
    val nav = rememberNavController()
    val entry by nav.currentBackStackEntryAsState()
    val destination = entry?.destination
    val onFeed = destination?.hasRoute(FeedRoute::class) == true
    Scaffold(
        containerColor = if (onFeed) Color.Black else MaterialTheme.colorScheme.background,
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
                                selectedIconColor = if (onFeed) Color.White else KendliColors.Field,
                                selectedTextColor = if (onFeed) Color.White else KendliColors.Field,
                                indicatorColor = if (onFeed) Color(0x33FFFFFF) else KendliColors.FieldSoft,
                                unselectedIconColor = if (onFeed) Color(0xB3FFFFFF) else KendliColors.Muted,
                                unselectedTextColor = if (onFeed) Color(0xB3FFFFFF) else KendliColors.Muted,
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
