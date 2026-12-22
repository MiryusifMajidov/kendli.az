package az.sifte.feature.post

import az.sifte.feature.post.res.*
import androidx.compose.foundation.background
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.navigationBarsPadding
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.statusBarsPadding
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.verticalScroll
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.outlined.Add
import androidx.compose.material.icons.outlined.Check
import androidx.compose.material.icons.outlined.RocketLaunch
import androidx.compose.material.icons.outlined.Visibility
import androidx.compose.material3.Icon
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import org.jetbrains.compose.resources.stringResource
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.ui.unit.dp
import androidx.navigation.NavController
import az.sifte.core.designsystem.SifteColors
import az.sifte.core.navigation.ListingRoute
import az.sifte.core.navigation.PostDoneRoute
import az.sifte.core.navigation.PostRoute
import az.sifte.core.navigation.PromoteRoute
import az.sifte.core.ui.PrimaryButton
import az.sifte.core.ui.SecondaryButton
import az.sifte.core.ui.clientConfig

/** PostDoneRoute: the listing is live at once (MODERATION_MODE=post), so it can be opened, and promoted where that is offered. */
@Composable
internal fun PostDoneScreen(listingId: String, nav: NavController) {
    Column(
        Modifier
            .fillMaxSize()
            .background(SifteColors.Ground)
            .statusBarsPadding()
            .navigationBarsPadding()
            .verticalScroll(rememberScrollState())
            .padding(24.dp),
        horizontalAlignment = Alignment.CenterHorizontally,
        verticalArrangement = Arrangement.Center,
    ) {
        Spacer(Modifier.size(32.dp))
        Box(Modifier.size(112.dp).background(SifteColors.FieldSoft, CircleShape), contentAlignment = Alignment.Center) {
            Box(Modifier.size(76.dp).background(SifteColors.Field, CircleShape), contentAlignment = Alignment.Center) {
                Icon(Icons.Outlined.Check, contentDescription = null, tint = SifteColors.FieldSoft, modifier = Modifier.size(48.dp))
            }
        }
        Spacer(Modifier.size(24.dp))
        Text(
            stringResource(Res.string.post_done_title),
            style = MaterialTheme.typography.headlineMedium,
            color = SifteColors.Ink,
            textAlign = TextAlign.Center,
        )
        Spacer(Modifier.size(10.dp))
        Text(
            stringResource(Res.string.post_done_body),
            style = MaterialTheme.typography.bodyLarge,
            color = SifteColors.Muted,
            textAlign = TextAlign.Center,
        )
        Spacer(Modifier.size(36.dp))
        PrimaryButton(
            text = stringResource(Res.string.post_done_view),
            onClick = {
                nav.navigate(ListingRoute(listingId)) {
                    popUpTo<PostDoneRoute> { inclusive = true }
                    launchSingleTop = true
                }
            },
            icon = Icons.Outlined.Visibility,
        )
        Spacer(Modifier.size(12.dp))
        if (clientConfig().promotions) {
            // The listing is active, so the API accepts promotion now. This screen stays below it: back returns here.
            PrimaryButton(
                text = stringResource(Res.string.post_done_promote),
                onClick = { nav.navigate(PromoteRoute(listingId)) { launchSingleTop = true } },
                icon = Icons.Outlined.RocketLaunch,
                color = SifteColors.FieldDark,
            )
            Spacer(Modifier.size(12.dp))
        }
        SecondaryButton(
            text = stringResource(Res.string.post_done_new),
            onClick = {
                nav.navigate(PostRoute) {
                    popUpTo<PostDoneRoute> { inclusive = true }
                    launchSingleTop = true
                }
            },
            icon = Icons.Outlined.Add,
            modifier = Modifier.fillMaxWidth(),
        )
        Spacer(Modifier.size(32.dp))
    }
}
