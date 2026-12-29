package az.sifte.feature.detail

import org.jetbrains.compose.resources.StringResource
import az.sifte.core.model.isVerified
import az.sifte.feature.detail.res.*
import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.PaddingValues
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.heightIn
import androidx.compose.foundation.layout.navigationBarsPadding
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.lazy.grid.GridCells
import androidx.compose.foundation.lazy.grid.GridItemSpan
import androidx.compose.foundation.lazy.grid.LazyVerticalGrid
import androidx.compose.foundation.lazy.grid.items
import androidx.compose.foundation.lazy.grid.rememberLazyGridState
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.outlined.Flag
import androidx.compose.material.icons.outlined.Info
import androidx.compose.material3.CircularProgressIndicator
import androidx.compose.material3.Icon
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Text
import androidx.compose.material3.TextButton
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.derivedStateOf
import androidx.compose.runtime.getValue
import androidx.compose.runtime.remember
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.graphics.Color
import org.jetbrains.compose.resources.pluralStringResource
import org.jetbrains.compose.resources.stringResource
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import androidx.lifecycle.compose.collectAsStateWithLifecycle
import androidx.navigation.NavController
import az.sifte.core.designsystem.SifteColors
import az.sifte.core.navigation.ListingRoute
import az.sifte.core.navigation.ReportRoute
import az.sifte.core.ui.ErrorState
import az.sifte.core.ui.SifteTopBar
import az.sifte.core.ui.ListingCardView
import az.sifte.core.ui.LoadingState
import az.sifte.core.ui.MessageState
import az.sifte.core.ui.SecondaryButton
import az.sifte.feature.detail.data.PublicProfile
import org.koin.compose.viewmodel.koinViewModel

@Composable
fun SellerScreen(nav: NavController, vm: SellerViewModel = koinViewModel()) {
    val state by vm.state.collectAsStateWithLifecycle()
    RefreshWhenStale(state.loadedAt) { vm.refresh(quiet = true) }
    Column(Modifier.fillMaxSize().background(MaterialTheme.colorScheme.background)) {
        SifteTopBar(title = stringResource(Res.string.detail_seller_title), onBack = { nav.popBackStack() }) {
            if (state.profile != null) {
                TextButton(onClick = { nav.navigate(ReportRoute("user", vm.userId)) }, modifier = Modifier.heightIn(min = 48.dp)) {
                    Icon(Icons.Outlined.Flag, contentDescription = null, tint = SifteColors.Danger, modifier = Modifier.size(20.dp))
                    Spacer(Modifier.width(4.dp))
                    Text(stringResource(Res.string.detail_report_user), color = SifteColors.Danger, fontWeight = FontWeight.Bold, fontSize = 16.sp)
                }
            }
        }
        val profile = state.profile
        SiftePullToRefresh(isRefreshing = state.refreshing, onRefresh = { vm.refresh() }, modifier = Modifier.fillMaxSize()) {
            when {
                state.loading && profile == null -> LoadingState()
                profile == null -> when (state.error) {
                    DetailError.UserNotFound, DetailError.SellerUnavailable -> MessageState(
                        title = stringResource(Res.string.detail_seller_not_found_title),
                        body = stringResource(Res.string.detail_err_user_not_found),
                        actionText = stringResource(Res.string.detail_go_back),
                        onAction = { nav.popBackStack() },
                        icon = Icons.Outlined.Info,
                    )
                    else -> PullableColumn { ErrorState(onRetry = vm::load) }
                }
                else -> SellerContent(state, profile, onOpen = { nav.navigate(ListingRoute(it)) }, onMore = vm::loadMore)
            }
        }
    }
}

@Composable
private fun SellerContent(state: SellerUiState, profile: PublicProfile, onOpen: (String) -> Unit, onMore: () -> Unit) {
    val grid = rememberLazyGridState()
    // Loads the next page when the user nears the end of the grid.
    val nearEnd by remember {
        derivedStateOf {
            val last = grid.layoutInfo.visibleItemsInfo.lastOrNull()?.index ?: 0
            last >= grid.layoutInfo.totalItemsCount - 4
        }
    }
    LaunchedEffect(nearEnd, state.nextCursor) {
        if (nearEnd && state.nextCursor != null && !state.moreFailed) onMore()
    }
    LazyVerticalGrid(
        columns = GridCells.Fixed(2),
        state = grid,
        modifier = Modifier.fillMaxSize().navigationBarsPadding(),
        contentPadding = PaddingValues(start = 16.dp, end = 16.dp, bottom = 24.dp),
        horizontalArrangement = Arrangement.spacedBy(12.dp),
        verticalArrangement = Arrangement.spacedBy(12.dp),
    ) {
        item(key = "profile", span = { GridItemSpan(maxLineSpan) }) { ProfileHeader(profile) }
        item(key = "title", span = { GridItemSpan(maxLineSpan) }) {
            Text(
                stringResource(Res.string.detail_seller_listings),
                style = MaterialTheme.typography.titleLarge, color = SifteColors.Ink,
                modifier = Modifier.padding(top = 8.dp),
            )
        }
        if (state.listings.isEmpty()) {
            item(key = "empty", span = { GridItemSpan(maxLineSpan) }) {
                Text(
                    stringResource(Res.string.detail_seller_empty),
                    color = SifteColors.Muted, fontSize = 16.sp, textAlign = TextAlign.Center,
                    modifier = Modifier.fillMaxWidth().padding(vertical = 32.dp),
                )
            }
        }
        items(state.listings, key = { it.id }) { card -> ListingCardView(card, onClick = { onOpen(card.id) }) }
        if (state.loadingMore || state.moreFailed) {
            item(key = "more", span = { GridItemSpan(maxLineSpan) }) {
                Box(Modifier.fillMaxWidth().padding(vertical = 8.dp), contentAlignment = Alignment.Center) {
                    if (state.loadingMore) CircularProgressIndicator(Modifier.size(28.dp), color = SifteColors.Field)
                    else SecondaryButton(stringResource(Res.string.detail_retry), onMore, Modifier.fillMaxWidth())
                }
            }
        }
    }
}

@Composable
private fun ProfileHeader(profile: PublicProfile) {
    Column(
        Modifier.fillMaxWidth().padding(top = 4.dp)
            .background(Color.White, RoundedCornerShape(18.dp))
            .border(1.dp, SifteColors.Line, RoundedCornerShape(18.dp))
            .padding(16.dp),
    ) {
        Row(verticalAlignment = Alignment.CenterVertically) {
            Avatar(profile.avatarUrl, 72)
            Spacer(Modifier.width(14.dp))
            Column(Modifier.weight(1f)) {
                Text(
                    profile.name?.takeIf { it.isNotBlank() } ?: stringResource(Res.string.detail_user),
                    style = MaterialTheme.typography.titleLarge, fontSize = 21.sp, color = SifteColors.Ink,
                )
                if (isVerified(profile.verifiedLevel)) VerifiedMark()
                yearOf(profile.memberSince)?.let {
                    Text(stringResource(Res.string.detail_member_since, it), color = SifteColors.Muted, fontSize = 16.sp)
                }
            }
        }
        Spacer(Modifier.height(12.dp))
        Box(
            Modifier.fillMaxWidth().background(SifteColors.FieldSoft, RoundedCornerShape(14.dp)).padding(vertical = 12.dp),
            contentAlignment = Alignment.Center,
        ) {
            Text(
                pluralStringResource(Res.plurals.detail_seller_active, profile.activeListings, profile.activeListings),
                color = SifteColors.FieldDark, fontWeight = FontWeight.ExtraBold, fontSize = 18.sp,
            )
        }
    }
}
