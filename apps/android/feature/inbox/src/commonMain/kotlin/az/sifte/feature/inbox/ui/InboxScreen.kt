package az.sifte.feature.inbox.ui

import az.sifte.feature.inbox.logic.Zone
import az.sifte.feature.inbox.logic.systemZone
import org.jetbrains.compose.resources.getString
import org.jetbrains.compose.resources.StringResource
import az.sifte.feature.inbox.res.*
import az.sifte.core.ui.nowMillis
import androidx.compose.foundation.background
import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.PaddingValues
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.defaultMinSize
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.heightIn
import androidx.compose.foundation.layout.navigationBarsPadding
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.items
import androidx.compose.foundation.lazy.rememberLazyListState
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.outlined.Campaign
import androidx.compose.material.icons.outlined.ChatBubbleOutline
import androidx.compose.material.icons.outlined.Forum
import androidx.compose.material.icons.outlined.Image
import androidx.compose.material.icons.outlined.Mic
import androidx.compose.material.icons.outlined.Notifications
import androidx.compose.material.icons.outlined.NotificationsNone
import androidx.compose.material.icons.outlined.Payments
import androidx.compose.material.icons.outlined.Search
import androidx.compose.material.icons.outlined.Storefront
import androidx.compose.material.icons.automirrored.outlined.TrendingDown
import androidx.compose.material.icons.outlined.VerifiedUser
import androidx.compose.material.icons.filled.Verified
import androidx.compose.material3.CircularProgressIndicator
import androidx.compose.material3.ExperimentalMaterial3Api
import androidx.compose.material3.HorizontalDivider
import androidx.compose.material3.Icon
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.SnackbarHost
import androidx.compose.material3.SnackbarHostState
import androidx.compose.material3.Text
import androidx.compose.material3.TextButton
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.remember
import androidx.compose.runtime.snapshotFlow
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.painter.ColorPainter
import androidx.compose.ui.graphics.vector.ImageVector
import androidx.compose.ui.layout.ContentScale
import org.jetbrains.compose.resources.pluralStringResource
import org.jetbrains.compose.resources.stringResource
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import androidx.lifecycle.compose.LifecycleResumeEffect
import androidx.lifecycle.compose.collectAsStateWithLifecycle
import androidx.navigation.NavController
import az.sifte.core.designsystem.SifteColors
import az.sifte.core.model.priceMainLabel
import az.sifte.core.navigation.ChatRoute
import az.sifte.core.navigation.EditListingRoute
import az.sifte.core.navigation.ListingRoute
import az.sifte.core.navigation.ProfileRoute
import az.sifte.core.navigation.SavedSearchesRoute
import az.sifte.core.navigation.VerifyRoute
import az.sifte.core.ui.ErrorState
import az.sifte.core.ui.SifteTopBar
import az.sifte.core.ui.LoadingState
import az.sifte.core.ui.MessageState
import az.sifte.core.ui.RequireSignIn
import az.sifte.core.ui.Segmented
import az.sifte.feature.inbox.R
import az.sifte.feature.inbox.data.ConversationDto
import az.sifte.feature.inbox.data.NotificationDto
import az.sifte.feature.inbox.logic.NotificationKind
import az.sifte.feature.inbox.logic.NotificationTarget
import az.sifte.feature.inbox.logic.PreviewKind
import az.sifte.feature.inbox.logic.listTime
import az.sifte.feature.inbox.logic.notificationKind
import az.sifte.feature.inbox.logic.parseIsoMillis
import az.sifte.feature.inbox.logic.previewKind
import coil3.compose.AsyncImage
import kotlinx.coroutines.flow.distinctUntilChanged
import kotlinx.coroutines.flow.filter
import org.koin.compose.viewmodel.koinViewModel

/** Gələnlər: conversations and notifications in two tabs. */
@Composable
fun InboxScreen(nav: NavController) {
    RequireSignIn(nav, stringResource(Res.string.inbox_signin_reason)) {
        InboxContent(nav, koinViewModel())
    }
}

@OptIn(ExperimentalMaterial3Api::class)
@Composable
private fun InboxContent(nav: NavController, vm: InboxViewModel) {
    val state by vm.state.collectAsStateWithLifecycle()
    val snackbar = remember { SnackbarHostState() }

    LifecycleResumeEffect(vm) {
        vm.onResume()
        onPauseOrDispose { }
    }
    LaunchedEffect(vm) {
        vm.effects.collect { effect ->
            when (effect) {
                is InboxEffect.Open -> nav.open(effect.target)
                is InboxEffect.Toast -> snackbar.showSnackbar(getString(effect.error.messageRes()))
            }
        }
    }

    Box(Modifier.fillMaxSize().background(SifteColors.Ground)) {
        Column(Modifier.fillMaxSize()) {
            SifteTopBar(title = stringResource(Res.string.inbox_title), onBack = { nav.popBackStack() }) {
                if (state.tab == InboxTab.Notifications && state.unreadNotifications > 0) {
                    TextButton(
                        onClick = vm::markAllRead,
                        enabled = !state.markingAllRead,
                        modifier = Modifier.heightIn(min = 48.dp),
                    ) {
                        Text(stringResource(Res.string.inbox_mark_all_read), color = SifteColors.Field, fontWeight = FontWeight.SemiBold, fontSize = 16.sp)
                    }
                }
            }
            Segmented(
                options = listOf(
                    InboxTab.Messages to tabLabel(stringResource(Res.string.inbox_tab_messages), state.unreadMessages),
                    InboxTab.Notifications to tabLabel(stringResource(Res.string.inbox_tab_notifications), state.unreadNotifications),
                ),
                selected = state.tab,
                onSelect = vm::selectTab,
                modifier = Modifier.padding(horizontal = 16.dp, vertical = 8.dp),
            )
            val section = if (state.tab == InboxTab.Messages) state.conversations else state.notifications
            SiftePullToRefresh(
                isRefreshing = section.refreshing,
                onRefresh = vm::pullToRefresh,
                modifier = Modifier.fillMaxSize(),
            ) {
                when (state.tab) {
                    InboxTab.Messages -> ConversationsTab(state, onOpen = { nav.navigate(ChatRoute(it.id)) }, onRetry = vm::retry)
                    InboxTab.Notifications -> NotificationsTab(state, onOpen = vm::openNotification, onMore = vm::loadMoreNotifications, onRetry = vm::retry)
                }
            }
        }
        SnackbarHost(snackbar, Modifier.align(Alignment.BottomCenter).navigationBarsPadding())
    }
}

private fun tabLabel(label: String, count: Int): String = if (count > 0) "$label ${if (count > 99) "99+" else count}" else label

private fun NavController.open(target: NotificationTarget) {
    when (target) {
        is NotificationTarget.Listing -> navigate(ListingRoute(target.listingId))
        is NotificationTarget.EditListing -> navigate(EditListingRoute(target.listingId))
        is NotificationTarget.Chat -> navigate(ChatRoute(target.conversationId))
        NotificationTarget.Profile -> navigate(ProfileRoute)
        NotificationTarget.Verify -> navigate(VerifyRoute)
        NotificationTarget.SavedSearches -> navigate(SavedSearchesRoute)
    }
}

// --- Messages ---

@Composable
private fun ConversationsTab(state: InboxUiState, onOpen: (ConversationDto) -> Unit, onRetry: () -> Unit) {
    val section = state.conversations
    val list = section.items
    when {
        list == null && section.error != null -> ScrollableState { ErrorState(onRetry) }
        list == null -> LoadingState()
        list.isEmpty() -> ScrollableState {
            MessageState(
                title = stringResource(Res.string.inbox_empty_messages_title),
                body = stringResource(Res.string.inbox_empty_messages_body),
                icon = Icons.Outlined.Forum,
            )
        }
        else -> {
            val now = remember(list) { nowMillis() }
            val zone = remember { systemZone() }
            LazyColumn(Modifier.fillMaxSize(), contentPadding = PaddingValues(bottom = 24.dp)) {
                items(list, key = { it.id }) { c ->
                    ConversationRow(c, now, zone, onClick = { onOpen(c) })
                    HorizontalDivider(color = SifteColors.Line, modifier = Modifier.padding(start = 88.dp))
                }
            }
        }
    }
}

/** Pull to refresh needs a scrollable child even when the screen only shows a message. */
@Composable
private fun ScrollableState(content: @Composable () -> Unit) {
    LazyColumn(Modifier.fillMaxSize()) { item { Box(Modifier.fillParentMaxSize()) { content() } } }
}

@Composable
private fun ConversationRow(c: ConversationDto, nowMs: Long, zone: Zone, onClick: () -> Unit) {
    val unread = c.unreadCount > 0
    val name = personName(c.otherParty.name, c.otherParty.deleted)
    Row(
        Modifier
            .fillMaxWidth()
            .background(if (unread) Color.White else SifteColors.Ground)
            .clickable(onClick = onClick)
            .heightIn(min = 84.dp)
            .padding(horizontal = 16.dp, vertical = 12.dp),
        verticalAlignment = Alignment.CenterVertically,
    ) {
        AsyncImage(
            model = c.listing.photoUrl,
            contentDescription = null,
            placeholder = ColorPainter(SifteColors.Line),
            error = ColorPainter(SifteColors.Line),
            fallback = ColorPainter(SifteColors.Line),
            contentScale = ContentScale.Crop,
            modifier = Modifier.size(60.dp).clip(RoundedCornerShape(12.dp)),
        )
        Spacer(Modifier.width(12.dp))
        Column(Modifier.weight(1f)) {
            Row(verticalAlignment = Alignment.CenterVertically) {
                Text(
                    name,
                    style = MaterialTheme.typography.titleMedium,
                    fontWeight = if (unread) FontWeight.Bold else FontWeight.SemiBold,
                    maxLines = 1,
                    overflow = TextOverflow.Ellipsis,
                    modifier = Modifier.weight(1f, fill = false),
                )
                if (c.otherParty.verifiedLevel > 0) {
                    Spacer(Modifier.width(4.dp))
                    Icon(Icons.Filled.Verified, contentDescription = stringResource(Res.string.inbox_verified), tint = SifteColors.Verify, modifier = Modifier.size(18.dp))
                }
                Spacer(Modifier.weight(1f))
                parseIsoMillis(c.updatedAt)?.let {
                    Text(listTime(it, nowMs, zone).text(), color = if (unread) SifteColors.Field else SifteColors.Muted, fontSize = 14.sp)
                }
            }
            Text(
                c.listing.title + " · " + (priceMainLabel(c.listing.priceTotalQ, null, null, null as String?) ?: stringResource(Res.string.inbox_negotiable)),
                color = SifteColors.Muted,
                fontSize = 16.sp,
                maxLines = 1,
                overflow = TextOverflow.Ellipsis,
            )
            Row(verticalAlignment = Alignment.CenterVertically, modifier = Modifier.padding(top = 2.dp)) {
                LastMessagePreview(c.lastMessage, unread, Modifier.weight(1f))
                if (unread) {
                    val label = pluralStringResource(Res.plurals.inbox_unread, c.unreadCount, c.unreadCount)
                    Box(
                        Modifier
                            .padding(start = 8.dp)
                            .defaultMinSize(minWidth = 24.dp, minHeight = 24.dp)
                            .background(SifteColors.Field, CircleShape)
                            .padding(horizontal = 7.dp)
                            .semantics { contentDescription = label },
                        contentAlignment = Alignment.Center,
                    ) {
                        Text(if (c.unreadCount > 99) "99+" else c.unreadCount.toString(), color = Color.White, fontSize = 13.sp, fontWeight = FontWeight.Bold)
                    }
                }
            }
        }
    }
}

@Composable
private fun LastMessagePreview(text: String?, unread: Boolean, modifier: Modifier) {
    val color = if (unread) SifteColors.Ink else SifteColors.Ink2
    val weight = if (unread) FontWeight.SemiBold else FontWeight.Normal
    Row(modifier, verticalAlignment = Alignment.CenterVertically) {
        val kind = previewKind(text)
        val icon: ImageVector? = when (kind) {
            PreviewKind.Voice -> Icons.Outlined.Mic
            PreviewKind.Image -> Icons.Outlined.Image
            else -> null
        }
        if (icon != null) {
            Icon(icon, contentDescription = null, tint = SifteColors.Field, modifier = Modifier.size(18.dp))
            Spacer(Modifier.width(4.dp))
        }
        val shown = when (kind) {
            PreviewKind.Voice -> stringResource(Res.string.inbox_voice_message)
            PreviewKind.Image -> stringResource(Res.string.inbox_photo)
            PreviewKind.None -> ""
            PreviewKind.Text -> text.orEmpty()
        }
        Text(shown, color = color, fontWeight = weight, fontSize = 16.sp, maxLines = 1, overflow = TextOverflow.Ellipsis)
    }
}

// --- Notifications ---

@Composable
private fun NotificationsTab(state: InboxUiState, onOpen: (NotificationDto) -> Unit, onMore: () -> Unit, onRetry: () -> Unit) {
    val section = state.notifications
    val list = section.items
    when {
        list == null && section.error != null -> ScrollableState { ErrorState(onRetry) }
        list == null -> LoadingState()
        list.isEmpty() -> ScrollableState {
            MessageState(
                title = stringResource(Res.string.inbox_empty_notifications_title),
                body = stringResource(Res.string.inbox_empty_notifications_body),
                icon = Icons.Outlined.NotificationsNone,
            )
        }
        else -> {
            val listState = rememberLazyListState()
            val now = remember(list) { nowMillis() }
            val zone = remember { systemZone() }
            LaunchedEffect(listState, state.notificationsCursor) {
                if (state.notificationsCursor == null) return@LaunchedEffect
                snapshotFlow {
                    val info = listState.layoutInfo
                    (info.visibleItemsInfo.lastOrNull()?.index ?: 0) >= info.totalItemsCount - 3
                }.distinctUntilChanged().filter { it }.collect { onMore() }
            }
            LazyColumn(Modifier.fillMaxSize(), state = listState, contentPadding = PaddingValues(bottom = 24.dp)) {
                items(list, key = { it.id }) { n ->
                    NotificationRow(n, now, zone, onClick = { onOpen(n) })
                    HorizontalDivider(color = SifteColors.Line, modifier = Modifier.padding(start = 76.dp))
                }
                if (state.loadingMoreNotifications) {
                    item(key = "more") {
                        Box(Modifier.fillMaxWidth().padding(16.dp), contentAlignment = Alignment.Center) {
                            CircularProgressIndicator(color = SifteColors.Field, modifier = Modifier.size(28.dp))
                        }
                    }
                }
            }
        }
    }
}

@Composable
private fun NotificationRow(n: NotificationDto, nowMs: Long, zone: Zone, onClick: () -> Unit) {
    val unread = n.readAt == null
    Row(
        Modifier
            .fillMaxWidth()
            .background(if (unread) Color.White else SifteColors.Ground)
            .clickable(onClick = onClick)
            .heightIn(min = 72.dp)
            .padding(horizontal = 16.dp, vertical = 12.dp),
        verticalAlignment = Alignment.Top,
    ) {
        Box(
            Modifier.size(44.dp).background(SifteColors.FieldSoft, CircleShape),
            contentAlignment = Alignment.Center,
        ) {
            Icon(notificationIcon(notificationKind(n.type)), contentDescription = null, tint = SifteColors.Field, modifier = Modifier.size(24.dp))
        }
        Spacer(Modifier.width(16.dp))
        Column(Modifier.weight(1f), verticalArrangement = Arrangement.spacedBy(2.dp)) {
            Text(
                n.title,
                style = MaterialTheme.typography.titleMedium,
                fontWeight = if (unread) FontWeight.Bold else FontWeight.SemiBold,
                maxLines = 2,
                overflow = TextOverflow.Ellipsis,
            )
            if (n.body.isNotBlank()) {
                Text(n.body, color = SifteColors.Ink2, fontSize = 16.sp, maxLines = 3, overflow = TextOverflow.Ellipsis)
            }
            parseIsoMillis(n.createdAt)?.let { Text(listTime(it, nowMs, zone).text(), color = SifteColors.Muted, fontSize = 14.sp) }
        }
        if (unread) {
            val label = stringResource(Res.string.inbox_unread_dot)
            Box(
                Modifier
                    .padding(start = 8.dp, top = 6.dp)
                    .size(12.dp)
                    .background(SifteColors.Field, CircleShape)
                    .semantics { contentDescription = label },
            )
        }
    }
}

private fun notificationIcon(kind: NotificationKind): ImageVector = when (kind) {
    NotificationKind.Listing -> Icons.Outlined.Storefront
    NotificationKind.Comment -> Icons.Outlined.ChatBubbleOutline
    NotificationKind.Message -> Icons.Outlined.Forum
    NotificationKind.Price -> Icons.AutoMirrored.Outlined.TrendingDown
    NotificationKind.Promotion -> Icons.Outlined.Campaign
    NotificationKind.Payment -> Icons.Outlined.Payments
    NotificationKind.Verification -> Icons.Outlined.VerifiedUser
    NotificationKind.Search -> Icons.Outlined.Search
    NotificationKind.Other -> Icons.Outlined.Notifications
}

