package az.sifte.feature.feed

import android.content.ActivityNotFoundException
import android.content.Intent
import android.net.Uri
import androidx.compose.foundation.background
import androidx.compose.foundation.layout.imePadding
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.PaddingValues
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.heightIn
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.statusBarsPadding
import androidx.compose.foundation.layout.WindowInsets
import androidx.compose.foundation.layout.asPaddingValues
import androidx.compose.foundation.layout.statusBars
import androidx.compose.foundation.pager.VerticalPager
import androidx.compose.foundation.pager.rememberPagerState
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.outlined.Agriculture
import androidx.compose.material.icons.outlined.CloudOff
import androidx.compose.material.icons.outlined.Refresh
import androidx.compose.material.icons.outlined.Search
import androidx.compose.material3.CircularProgressIndicator
import androidx.compose.material3.Icon
import androidx.compose.material3.IconButton
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.SnackbarHost
import androidx.compose.material3.SnackbarHostState
import androidx.compose.material3.Surface
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.key
import androidx.compose.runtime.remember
import androidx.compose.runtime.rememberCoroutineScope
import androidx.compose.runtime.snapshotFlow
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.vector.ImageVector
import androidx.compose.ui.platform.LocalConfiguration
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.platform.LocalResources
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import androidx.lifecycle.Lifecycle
import androidx.lifecycle.compose.LocalLifecycleOwner
import androidx.lifecycle.compose.collectAsStateWithLifecycle
import androidx.lifecycle.repeatOnLifecycle
import androidx.navigation.NavController
import az.sifte.core.designsystem.SifteColors
import az.sifte.core.model.Category
import az.sifte.core.navigation.SearchRoute
import az.sifte.core.navigation.ListingRoute
import az.sifte.core.navigation.ChatRoute
import az.sifte.core.navigation.LoginRoute
import az.sifte.core.navigation.ReportRoute
import az.sifte.core.navigation.SellerRoute
import az.sifte.core.ui.ChipRow
import az.sifte.core.ui.InboxButton
import az.sifte.core.ui.PrimaryButton
import kotlinx.coroutines.launch
import org.koin.compose.viewmodel.koinViewModel

/** Əsas tab: one listing per screen, swipe up for the next. */
@Composable
fun FeedScreen(nav: NavController, vm: FeedViewModel = koinViewModel()) {
    val state by vm.state.collectAsStateWithLifecycle()
    val context = LocalContext.current
    val resources = LocalResources.current
    val snackbar = remember { SnackbarHostState() }
    val scope = rememberCoroutineScope()
    val lifecycleOwner = LocalLifecycleOwner.current
    val target = translationTarget(LocalConfiguration.current.locales[0]?.language.orEmpty())

    LaunchedEffect(vm, lifecycleOwner) {
        lifecycleOwner.repeatOnLifecycle(Lifecycle.State.STARTED) {
            vm.effects.collect { effect ->
                when (effect) {
                    FeedEffect.OpenLogin -> nav.navigate(LoginRoute)
                    is FeedEffect.OpenChat -> nav.navigate(ChatRoute(effect.conversationId))
                    is FeedEffect.Dial -> try {
                        context.startActivity(Intent(Intent.ACTION_DIAL, Uri.parse("tel:${effect.phone}")))
                    } catch (e: ActivityNotFoundException) {
                        scope.launch { snackbar.showSnackbar(resources.getString(FeedMessage.NoDialer.textRes())) }
                    }
                    is FeedEffect.Share -> {
                        val send = Intent(Intent.ACTION_SEND).apply {
                            type = "text/plain"
                            putExtra(Intent.EXTRA_TEXT, effect.text)
                        }
                        try {
                            context.startActivity(Intent.createChooser(send, resources.getString(R.string.feed_share_chooser)))
                        } catch (e: ActivityNotFoundException) {
                            scope.launch { snackbar.showSnackbar(resources.getString(FeedMessage.Unknown.textRes())) }
                        }
                    }
                    is FeedEffect.Show -> scope.launch {
                        snackbar.currentSnackbarData?.dismiss()
                        snackbar.showSnackbar(resources.getString(effect.message.textRes()))
                    }
                }
            }
        }
    }

    // Back from the post wizard: start over so the new listing can show; asked by another screen
    // (a like or save on the listing page): update the counters on screen.
    RefreshRequests(nav, onRequest = vm::refreshVisible, onPosted = vm::refresh)
    RefreshWhenStale(state.loadedAt, vm::refreshQuietly)

    val indicatorTop = WindowInsets.statusBars.asPaddingValues().calculateTopPadding() + 60.dp
    Box(Modifier.fillMaxSize().background(Color.Black)) {
        if (state.status == LoadStatus.Loading) {
            CircularProgressIndicator(Modifier.align(Alignment.Center), color = Color.White)
        } else {
            SiftePullToRefresh(
                isRefreshing = state.refreshing,
                onRefresh = vm::refresh,
                modifier = Modifier.fillMaxSize(),
                indicatorPadding = PaddingValues(top = indicatorTop),
            ) {
                when {
                    state.status == LoadStatus.Error -> FeedMessageView(
                        icon = Icons.Outlined.CloudOff,
                        title = stringResource(R.string.feed_error_title),
                        body = stringResource((state.error ?: FeedMessage.Network).textRes()),
                        actionText = stringResource(R.string.feed_retry),
                        onAction = vm::retry,
                    )
                    state.items.isEmpty() -> FeedMessageView(
                        icon = Icons.Outlined.Agriculture,
                        title = stringResource(R.string.feed_empty_title),
                        body = stringResource(R.string.feed_empty_body),
                        actionText = if (state.category != null) stringResource(R.string.feed_show_all) else null,
                        onAction = { vm.selectCategory(null) },
                    )
                    // A new generation (pull to refresh) builds the pager again, on the first card.
                    else -> key(state.category, state.generation) {
                        FeedPager(
                            state = state,
                            vm = vm,
                            onOpen = { nav.navigate(ListingRoute(it)) },
                            onSeller = { nav.navigate(SellerRoute(it)) },
                            target = target,
                        )
                    }
                }
            }
        }

        FeedTopBar(
            selected = state.category,
            onSelect = vm::selectCategory,
            onSearch = { nav.navigate(SearchRoute()) },
            nav = nav,
        )

        SnackbarHost(snackbar, Modifier.align(Alignment.BottomCenter).imePadding().padding(bottom = 8.dp))
    }

    state.comments?.let { comments ->
        CommentsSheet(
            ui = comments,
            count = state.reactions[comments.listingId]?.comments,
            signedIn = state.signedIn,
            onDismiss = vm::closeComments,
            onRetry = vm::retryComments,
            onMore = vm::loadMoreComments,
            onSend = vm::sendComment,
            onDelete = vm::deleteComment,
            onReport = { commentId ->
                vm.closeComments()
                nav.navigate(if (state.signedIn) ReportRoute(targetType = "comment", targetId = commentId) else LoginRoute)
            },
            onLogin = {
                vm.closeComments()
                nav.navigate(LoginRoute)
            },
        )
    }
}

@Composable
private fun FeedPager(
    state: FeedUiState,
    vm: FeedViewModel,
    onOpen: (String) -> Unit,
    onSeller: (String) -> Unit,
    target: String,
) {
    val pagerState = rememberPagerState(pageCount = { state.items.size })
    LaunchedEffect(pagerState) {
        snapshotFlow { pagerState.settledPage }.collect { vm.onPageSettled(it) }
    }
    Box(Modifier.fillMaxSize()) {
        VerticalPager(
            state = pagerState,
            modifier = Modifier.fillMaxSize(),
            beyondViewportPageCount = 1,
            key = { index -> state.items.getOrNull(index)?.id ?: index },
        ) { index ->
            val item = state.items.getOrNull(index) ?: return@VerticalPager
            FeedPage(
                item = item,
                details = state.details[item.id],
                reactions = state.reactions[item.id],
                translation = state.translations[item.id],
                calling = state.calling == item.id,
                actions = FeedPageActions(
                    onLike = { vm.toggleLike(item.id) },
                    onSave = { vm.toggleSave(item.id) },
                    onComments = { vm.openComments(item.id) },
                    onShare = { vm.share(item.id) },
                    onCall = { vm.call(item.id) },
                    onChat = { vm.writeMessage(item.id) },
                    onTranslate = { vm.translate(item.id, target) },
                    onOpen = { onOpen(item.id) },
                    onSeller = onSeller,
                ),
            )
        }
        val atEnd = pagerState.currentPage >= state.items.lastIndex
        if (atEnd && state.loadMoreFailed) {
            Surface(
                onClick = vm::loadMore,
                shape = RoundedCornerShape(50),
                color = Color.White,
                modifier = Modifier.align(Alignment.Center).heightIn(min = 48.dp),
            ) {
                Row(Modifier.padding(horizontal = 20.dp, vertical = 12.dp), verticalAlignment = Alignment.CenterVertically) {
                    Icon(Icons.Outlined.Refresh, contentDescription = null, tint = SifteColors.Ink)
                    Spacer(Modifier.size(8.dp))
                    Text(stringResource(R.string.feed_load_more_failed), color = SifteColors.Ink, fontSize = 16.sp, fontWeight = FontWeight.SemiBold)
                }
            }
        } else if (atEnd && state.loadingMore) {
            CircularProgressIndicator(Modifier.align(Alignment.Center), color = Color.White)
        }
    }
}

/** Category chips, search and inbox, in white over the photo. */
@Composable
private fun FeedTopBar(selected: Category?, onSelect: (Category?) -> Unit, onSearch: () -> Unit, nav: NavController) {
    val options: List<Pair<Category?, String>> = listOf(
        null to stringResource(R.string.feed_all),
        Category.Land to stringResource(R.string.feed_cat_land),
        Category.Machinery to stringResource(R.string.feed_cat_machinery),
        Category.Market to stringResource(R.string.feed_cat_market),
        Category.Service to stringResource(R.string.feed_cat_service),
    )
    Row(
        Modifier.fillMaxWidth().statusBarsPadding().padding(top = 8.dp, end = 4.dp),
        verticalAlignment = Alignment.CenterVertically,
    ) {
        ChipRow(
            options = options,
            selected = selected,
            onSelect = onSelect,
            modifier = Modifier.weight(1f),
            contentPadding = PaddingValues(start = 12.dp, end = 8.dp),
        )
        IconButton(onClick = onSearch, modifier = Modifier.size(48.dp)) {
            Icon(Icons.Outlined.Search, contentDescription = stringResource(R.string.feed_search), tint = Color.White)
        }
        InboxButton(nav, tint = Color.White)
    }
}

/** Empty and error states, white on black. */
@Composable
private fun FeedMessageView(icon: ImageVector, title: String, body: String, actionText: String?, onAction: () -> Unit) {
    // Scrollable, so the message can be pulled down to try again.
    PullableColumn(
        Modifier.padding(horizontal = 32.dp),
        horizontalAlignment = Alignment.CenterHorizontally,
        verticalArrangement = Arrangement.Center,
    ) {
        Icon(icon, contentDescription = null, tint = Color.White.copy(alpha = 0.8f), modifier = Modifier.size(56.dp))
        Spacer(Modifier.size(16.dp))
        Text(title, color = Color.White, style = MaterialTheme.typography.titleLarge, textAlign = TextAlign.Center)
        Spacer(Modifier.size(8.dp))
        Text(body, color = Color.White.copy(alpha = 0.8f), style = MaterialTheme.typography.bodyLarge, textAlign = TextAlign.Center)
        if (actionText != null) {
            Spacer(Modifier.size(24.dp))
            PrimaryButton(actionText, onAction, Modifier.fillMaxWidth(0.75f))
        }
    }
}
