package az.sifte.ios

import androidx.compose.foundation.background
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.padding
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.outlined.CheckCircle
import androidx.compose.material.icons.outlined.Construction
import androidx.compose.material.icons.outlined.Home
import androidx.compose.material.icons.outlined.Person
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
import androidx.compose.runtime.rememberCoroutineScope
import androidx.compose.ui.Modifier
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.vector.ImageVector
import androidx.navigation.NavController
import androidx.navigation.NavDestination.Companion.hasRoute
import androidx.navigation.NavGraph.Companion.findStartDestination
import androidx.navigation.NavGraphBuilder
import androidx.navigation.compose.NavHost
import androidx.navigation.compose.composable
import androidx.navigation.compose.currentBackStackEntryAsState
import androidx.navigation.compose.rememberNavController
import az.sifte.core.designsystem.SifteColors
import az.sifte.core.navigation.ChatRoute
import az.sifte.core.navigation.FeedRoute
import az.sifte.core.navigation.InboxRoute
import az.sifte.core.navigation.ListingRoute
import az.sifte.core.navigation.ProfileRoute
import az.sifte.core.navigation.ReportRoute
import az.sifte.core.navigation.SearchRoute
import az.sifte.core.navigation.SellerRoute
import az.sifte.core.network.SessionManager
import az.sifte.core.network.SifteHttp
import az.sifte.core.ui.MessageState
import az.sifte.core.ui.RequireSignIn
import az.sifte.core.ui.SifteTopBar
import az.sifte.feature.auth.authGraph
import az.sifte.feature.feed.feedGraph
import az.sifte.ios.res.Res
import az.sifte.ios.res.profile_reason
import az.sifte.ios.res.profile_sign_out
import az.sifte.ios.res.profile_signed_in
import az.sifte.ios.res.profile_signed_in_body
import az.sifte.ios.res.soon_back
import az.sifte.ios.res.soon_body
import az.sifte.ios.res.soon_title
import az.sifte.ios.res.tab_home
import az.sifte.ios.res.tab_profile
import io.ktor.client.request.post
import io.ktor.client.request.setBody
import io.ktor.http.ContentType
import io.ktor.http.contentType
import kotlin.reflect.KClass
import kotlinx.coroutines.launch
import kotlinx.serialization.Serializable
import org.jetbrains.compose.resources.StringResource
import org.jetbrains.compose.resources.stringResource
import org.koin.compose.koinInject

private data class Tab(val route: Any, val type: KClass<*>, val label: StringResource, val icon: ImageVector)

private val TABS = listOf(
    Tab(FeedRoute, FeedRoute::class, Res.string.tab_home, Icons.Outlined.Home),
    Tab(ProfileRoute, ProfileRoute::class, Res.string.tab_profile, Icons.Outlined.Person),
)

/**
 * First iPhone version: the feed and sign-in are the same screens as on Android. The other features are still
 * Android-only modules; until they are shared, the places that lead to them open [SoonScreen].
 */
@Composable
internal fun IosApp(onDarkScreen: (Boolean) -> Unit) {
    val nav = rememberNavController()
    val entry by nav.currentBackStackEntryAsState()
    val destination = entry?.destination
    val onFeed = destination?.hasRoute(FeedRoute::class) == true
    // Until the first screen is known it is the feed that is about to open.
    LaunchedEffect(onFeed, destination == null) { onDarkScreen(onFeed || destination == null) }
    Scaffold(
        containerColor = if (onFeed) Color.Black else MaterialTheme.colorScheme.background,
        bottomBar = {
            if (destination != null && TABS.any { destination.hasRoute(it.type) }) {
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
                            label = { Text(stringResource(tab.label), maxLines = 1, style = MaterialTheme.typography.labelSmall) },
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
            authGraph(nav)
            composable<ProfileRoute> { ProfileScreen(nav) }
            soon<ListingRoute>(nav)
            soon<SellerRoute>(nav)
            soon<SearchRoute>(nav)
            soon<InboxRoute>(nav)
            soon<ChatRoute>(nav)
            soon<ReportRoute>(nav)
        }
    }
}

private inline fun <reified T : Any> NavGraphBuilder.soon(nav: NavController) {
    composable<T> { SoonScreen(onBack = { nav.popBackStack() }) }
}

@Composable
private fun SoonScreen(onBack: () -> Unit) {
    Column(Modifier.fillMaxSize().background(SifteColors.Ground)) {
        SifteTopBar(title = stringResource(Res.string.soon_title), onBack = onBack)
        MessageState(
            title = stringResource(Res.string.soon_title),
            body = stringResource(Res.string.soon_body),
            actionText = stringResource(Res.string.soon_back),
            onAction = onBack,
            icon = Icons.Outlined.Construction,
        )
    }
}

@Serializable private data class LogoutBody(val refreshToken: String)

/** Enough to try signing in and out; the full profile comes with its shared module. */
@Composable
private fun ProfileScreen(nav: NavController) {
    val session: SessionManager = koinInject()
    val http: SifteHttp = koinInject()
    val scope = rememberCoroutineScope()
    Column(Modifier.fillMaxSize().background(SifteColors.Ground)) {
        SifteTopBar(title = stringResource(Res.string.tab_profile))
        RequireSignIn(nav, reason = stringResource(Res.string.profile_reason)) {
            MessageState(
                title = stringResource(Res.string.profile_signed_in),
                body = stringResource(Res.string.profile_signed_in_body),
                actionText = stringResource(Res.string.profile_sign_out),
                onAction = {
                    scope.launch {
                        // Best effort: without a connection the token simply expires on the server.
                        session.tokens()?.refreshToken?.let { token ->
                            runCatching {
                                http.client.post("auth/logout") {
                                    contentType(ContentType.Application.Json)
                                    setBody(LogoutBody(token))
                                }
                            }
                        }
                        session.signOut()
                    }
                },
                icon = Icons.Outlined.CheckCircle,
            )
        }
    }
}
