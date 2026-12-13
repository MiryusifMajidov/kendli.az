package az.kendli.app

import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.padding
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.outlined.Agriculture
import androidx.compose.material.icons.outlined.Build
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
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.graphics.vector.ImageVector
import androidx.compose.ui.text.style.TextOverflow
import androidx.navigation.NavDestination.Companion.hasRoute
import androidx.navigation.NavGraph.Companion.findStartDestination
import androidx.navigation.compose.NavHost
import androidx.navigation.compose.composable
import androidx.navigation.compose.currentBackStackEntryAsState
import androidx.navigation.compose.rememberNavController
import az.kendli.core.designsystem.KendliColors
import az.kendli.core.model.Category
import az.kendli.core.network.KendliApi
import az.kendli.feature.listings.ListingsRoute
import kotlinx.serialization.Serializable
import kotlin.reflect.KClass

@Serializable data object HomeRoute
@Serializable data object LandRoute
@Serializable data object MarketRoute
@Serializable data object ServicesRoute
@Serializable data object ProfileRoute

private data class Tab(val route: Any, val type: KClass<*>, val label: String, val icon: ImageVector)

private val TABS = listOf(
    Tab(HomeRoute, HomeRoute::class, "Əsas", Icons.Outlined.Home),
    Tab(LandRoute, LandRoute::class, "Torpaq·Texnika", Icons.Outlined.Agriculture),
    Tab(MarketRoute, MarketRoute::class, "Bazar", Icons.Outlined.ShoppingBasket),
    Tab(ServicesRoute, ServicesRoute::class, "Xidmətlər", Icons.Outlined.Build),
    Tab(ProfileRoute, ProfileRoute::class, "Profil", Icons.Outlined.Person),
)

@Composable
fun KendliApp(api: KendliApi) {
    val nav = rememberNavController()
    val entry by nav.currentBackStackEntryAsState()
    Scaffold(
        bottomBar = {
            NavigationBar(containerColor = MaterialTheme.colorScheme.surface) {
                TABS.forEach { tab ->
                    val selected = entry?.destination?.hasRoute(tab.type) == true
                    NavigationBarItem(
                        selected = selected,
                        onClick = {
                            nav.navigate(tab.route) {
                                popUpTo(nav.graph.findStartDestination().id) { saveState = true }
                                launchSingleTop = true
                                restoreState = true
                            }
                        },
                        icon = { Icon(tab.icon, contentDescription = null) },
                        label = { Text(tab.label, maxLines = 1, overflow = TextOverflow.Ellipsis, style = MaterialTheme.typography.labelSmall) },
                        colors = NavigationBarItemDefaults.colors(
                            selectedIconColor = KendliColors.Field, selectedTextColor = KendliColors.Field,
                            indicatorColor = KendliColors.FieldSoft, unselectedIconColor = KendliColors.Muted, unselectedTextColor = KendliColors.Muted,
                        ),
                    )
                }
            }
        },
    ) { padding ->
        NavHost(nav, startDestination = HomeRoute, modifier = Modifier.padding(padding)) {
            // The TikTok-style feed replaces this list in the next step.
            composable<HomeRoute> { ListingsRoute(api, category = null, title = "Bütün elanlar") }
            composable<LandRoute> { ListingsRoute(api, category = Category.Land, title = "Torpaq və Texnika") }
            composable<MarketRoute> { ListingsRoute(api, category = Category.Market, title = "Bazar") }
            composable<ServicesRoute> { ListingsRoute(api, category = Category.Service, title = "Xidmətlər") }
            composable<ProfileRoute> { Box(Modifier.fillMaxSize(), contentAlignment = Alignment.Center) { Text("Profil — giriş növbəti mərhələdə") } }
        }
    }
}
