package az.sifte.feature.profile

import az.sifte.feature.profile.res.*
import androidx.compose.foundation.background
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.PaddingValues
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.lazy.grid.GridCells
import androidx.compose.foundation.lazy.grid.GridItemSpan
import androidx.compose.foundation.lazy.grid.LazyVerticalGrid
import androidx.compose.foundation.lazy.grid.items
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.filled.Bookmark
import androidx.compose.material.icons.filled.Favorite
import androidx.compose.material.icons.outlined.BookmarkBorder
import androidx.compose.material.icons.outlined.FavoriteBorder
import androidx.compose.material3.CircularProgressIndicator
import androidx.compose.material3.Icon
import androidx.compose.material3.IconButton
import androidx.compose.material3.SnackbarHost
import androidx.compose.material3.SnackbarHostState
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.remember
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.graphics.Color
import org.jetbrains.compose.resources.stringResource
import androidx.compose.ui.unit.dp
import androidx.lifecycle.compose.collectAsStateWithLifecycle
import androidx.navigation.NavController
import az.sifte.core.designsystem.SifteColors
import az.sifte.core.navigation.FeedRoute
import az.sifte.core.navigation.ListingRoute
import az.sifte.core.ui.ErrorState
import az.sifte.core.ui.SifteTopBar
import az.sifte.core.ui.ListingCardView
import az.sifte.core.ui.LoadingState
import az.sifte.core.ui.MessageState
import az.sifte.core.ui.SecondaryButton
import org.koin.compose.viewmodel.koinViewModel
import org.koin.core.parameter.parametersOf

@Composable
fun SavedListingsScreen(nav: NavController, kind: String) {
    val vm: SavedListingsViewModel = koinViewModel(key = "saved-$kind") { parametersOf(kind) }
    val state by vm.state.collectAsStateWithLifecycle()
    val likes = state.kind == SavedKind.LIKES
    val snackbar = remember { SnackbarHostState() }
    val noticeText = state.notice?.let { stringResource(it.messageRes()) }
    LaunchedEffect(state.notice) {
        if (noticeText != null) { snackbar.showSnackbar(noticeText); vm.noticeShown() }
    }

    // Back from a listing (maybe unliked or unsaved there), or from the background: reload quietly.
    RefreshOnReturn { vm.refresh(quiet = true) }

    Box(Modifier.fillMaxSize().background(SifteColors.Ground)) {
        Column(Modifier.fillMaxSize()) {
            SifteTopBar(
                title = stringResource(if (likes) Res.string.profile_menu_liked else Res.string.profile_menu_saved),
                onBack = { nav.popBackStack() },
            )
            SiftePullToRefresh(isRefreshing = state.refreshing, onRefresh = { vm.refresh() }, modifier = Modifier.fillMaxSize()) {
                when {
                    state.loading && state.items.isEmpty() -> LoadingState()
                    state.error != null && state.items.isEmpty() -> PullableColumn { ErrorState(onRetry = vm::load) }
                    state.items.isEmpty() -> PullableColumn {
                        MessageState(
                            title = stringResource(if (likes) Res.string.profile_liked_empty else Res.string.profile_saved_empty),
                            body = stringResource(if (likes) Res.string.profile_liked_empty_body else Res.string.profile_saved_empty_body),
                            actionText = stringResource(Res.string.profile_browse),
                            onAction = { nav.navigate(FeedRoute) { launchSingleTop = true } },
                            icon = if (likes) Icons.Outlined.FavoriteBorder else Icons.Outlined.BookmarkBorder,
                        )
                    }
                    else -> LazyVerticalGrid(
                        columns = GridCells.Fixed(2),
                        contentPadding = PaddingValues(12.dp),
                        horizontalArrangement = Arrangement.spacedBy(10.dp),
                        verticalArrangement = Arrangement.spacedBy(10.dp),
                        modifier = Modifier.fillMaxSize(),
                    ) {
                        items(state.items, key = { it.id }) { card ->
                            Box {
                                ListingCardView(card, onClick = { nav.navigate(ListingRoute(card.id)) })
                                IconButton(
                                    onClick = { vm.remove(card.id) },
                                    enabled = state.removingId == null,
                                    modifier = Modifier.align(Alignment.TopEnd).padding(4.dp).size(48.dp),
                                ) {
                                    Box(Modifier.size(36.dp).background(Color.White, CircleShape), contentAlignment = Alignment.Center) {
                                        Icon(
                                            if (likes) Icons.Filled.Favorite else Icons.Filled.Bookmark,
                                            contentDescription = stringResource(if (likes) Res.string.profile_unlike else Res.string.profile_unsave),
                                            tint = if (likes) SifteColors.Danger else SifteColors.Field,
                                        )
                                    }
                                }
                            }
                        }
                        if (state.nextCursor != null) {
                            item(span = { GridItemSpan(maxLineSpan) }) {
                                Box(Modifier.fillMaxWidth().padding(8.dp), contentAlignment = Alignment.Center) {
                                    if (state.loadingMore) CircularProgressIndicator(color = SifteColors.Field)
                                    else SecondaryButton(stringResource(Res.string.profile_load_more), onClick = vm::loadMore, modifier = Modifier.fillMaxWidth())
                                }
                            }
                        }
                    }
                }
            }
        }
        SnackbarHost(snackbar, Modifier.align(Alignment.BottomCenter).padding(16.dp))
    }
}
