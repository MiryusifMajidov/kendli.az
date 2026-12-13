package az.kendli.feature.post

import androidx.compose.foundation.background
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.navigationBarsPadding
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.statusBarsPadding
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.verticalScroll
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.automirrored.outlined.ListAlt
import androidx.compose.material.icons.outlined.Check
import androidx.compose.material.icons.outlined.Info
import androidx.compose.material3.Icon
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.ui.unit.dp
import androidx.navigation.NavController
import az.kendli.core.designsystem.KendliColors
import az.kendli.core.navigation.PostDoneRoute
import az.kendli.core.navigation.ProfileRoute
import az.kendli.core.ui.PrimaryButton

/** PostDoneRoute: the listing was sent to moderation. */
@Composable
@Suppress("UNUSED_PARAMETER") // kept: the route carries it, and promotion will need it once the listing is live
internal fun PostDoneScreen(listingId: String, nav: NavController) {
    Column(
        Modifier
            .fillMaxSize()
            .background(KendliColors.Ground)
            .statusBarsPadding()
            .navigationBarsPadding()
            .verticalScroll(rememberScrollState())
            .padding(24.dp),
        horizontalAlignment = Alignment.CenterHorizontally,
        verticalArrangement = Arrangement.Center,
    ) {
        Spacer(Modifier.size(32.dp))
        Box(Modifier.size(112.dp).background(KendliColors.FieldSoft, CircleShape), contentAlignment = Alignment.Center) {
            Box(Modifier.size(76.dp).background(KendliColors.Field, CircleShape), contentAlignment = Alignment.Center) {
                Icon(Icons.Outlined.Check, contentDescription = null, tint = KendliColors.FieldSoft, modifier = Modifier.size(48.dp))
            }
        }
        Spacer(Modifier.size(24.dp))
        Text(
            stringResource(R.string.post_done_title),
            style = MaterialTheme.typography.headlineMedium,
            color = KendliColors.Ink,
            textAlign = TextAlign.Center,
        )
        Spacer(Modifier.size(10.dp))
        Text(
            stringResource(R.string.post_done_body),
            style = MaterialTheme.typography.bodyLarge,
            color = KendliColors.Muted,
            textAlign = TextAlign.Center,
        )
        Spacer(Modifier.size(36.dp))
        // A listing under review cannot be promoted yet (the API answers "only for active listings"), so no button here.
        PrimaryButton(
            text = stringResource(R.string.post_done_my_listings),
            onClick = {
                nav.navigate(ProfileRoute) {
                    popUpTo<PostDoneRoute> { inclusive = true }
                    launchSingleTop = true
                }
            },
            icon = Icons.AutoMirrored.Outlined.ListAlt,
        )
        Spacer(Modifier.size(16.dp))
        Row(
            Modifier.fillMaxWidth().background(KendliColors.FieldSoft, RoundedCornerShape(14.dp)).padding(14.dp),
            verticalAlignment = Alignment.CenterVertically,
        ) {
            Icon(Icons.Outlined.Info, contentDescription = null, tint = KendliColors.FieldDark, modifier = Modifier.size(22.dp))
            Spacer(Modifier.width(10.dp))
            Text(
                stringResource(R.string.post_done_promote_later),
                style = MaterialTheme.typography.bodyLarge,
                color = KendliColors.Ink2,
            )
        }
        Spacer(Modifier.size(32.dp))
    }
}
