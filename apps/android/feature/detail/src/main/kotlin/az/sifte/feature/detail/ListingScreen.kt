package az.sifte.feature.detail

import android.content.ActivityNotFoundException
import android.content.Context
import android.content.Intent
import android.net.Uri
import androidx.compose.foundation.BorderStroke
import androidx.compose.foundation.Image
import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.BoxWithConstraints
import androidx.compose.foundation.layout.asPaddingValues
import androidx.compose.foundation.layout.statusBars
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.ColumnScope
import androidx.compose.foundation.layout.PaddingValues
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.RowScope
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.WindowInsets
import androidx.compose.foundation.layout.aspectRatio
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.imePadding
import androidx.compose.foundation.layout.heightIn
import androidx.compose.foundation.layout.navigationBarsPadding
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.statusBarsPadding
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.LazyRow
import androidx.compose.foundation.lazy.items
import androidx.compose.foundation.pager.HorizontalPager
import androidx.compose.foundation.pager.rememberPagerState
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.automirrored.outlined.ArrowBack
import androidx.compose.material.icons.automirrored.outlined.Chat
import androidx.compose.material.icons.automirrored.outlined.Send
import androidx.compose.material.icons.filled.Bookmark
import androidx.compose.material.icons.filled.Call
import androidx.compose.material.icons.filled.Favorite
import androidx.compose.material.icons.filled.MoreVert
import androidx.compose.material.icons.outlined.BarChart
import androidx.compose.material.icons.outlined.BookmarkBorder
import androidx.compose.material.icons.outlined.Delete
import androidx.compose.material.icons.outlined.Edit
import androidx.compose.material.icons.outlined.FavoriteBorder
import androidx.compose.material.icons.outlined.Flag
import androidx.compose.material.icons.outlined.Forum
import androidx.compose.material.icons.outlined.Info
import androidx.compose.material.icons.outlined.LocationOn
import androidx.compose.material.icons.outlined.Person
import androidx.compose.material.icons.outlined.Schedule
import androidx.compose.material.icons.outlined.Share
import androidx.compose.material.icons.outlined.Translate
import androidx.compose.material.icons.outlined.Verified
import androidx.compose.material.icons.outlined.Visibility
import androidx.compose.material3.AlertDialog
import androidx.compose.material3.CircularProgressIndicator
import androidx.compose.material3.DropdownMenu
import androidx.compose.material3.DropdownMenuItem
import androidx.compose.material3.HorizontalDivider
import androidx.compose.material3.Icon
import androidx.compose.material3.IconButton
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.OutlinedTextField
import androidx.compose.material3.OutlinedTextFieldDefaults
import androidx.compose.material3.Scaffold
import androidx.compose.material3.SnackbarHost
import androidx.compose.material3.SnackbarHostState
import androidx.compose.material3.Surface
import androidx.compose.material3.Text
import androidx.compose.material3.TextButton
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.rememberCoroutineScope
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.vector.ImageVector
import androidx.compose.ui.layout.ContentScale
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.res.painterResource
import androidx.compose.ui.res.pluralStringResource
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.semantics.Role
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.semantics.role
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import androidx.lifecycle.compose.collectAsStateWithLifecycle
import androidx.navigation.NavController
import az.sifte.core.designsystem.SifteColors
import az.sifte.core.navigation.ChatRoute
import az.sifte.core.navigation.EditListingRoute
import az.sifte.core.navigation.ListingRoute
import az.sifte.core.navigation.LoginRoute
import az.sifte.core.navigation.MyListingStatsRoute
import az.sifte.core.navigation.ReportRoute
import az.sifte.core.navigation.SellerRoute
import az.sifte.core.ui.Badge
import az.sifte.core.ui.ErrorState
import az.sifte.core.ui.ListingCardView
import az.sifte.core.ui.LoadingState
import az.sifte.core.ui.MapPin
import az.sifte.core.ui.LatLng
import az.sifte.core.ui.MessageState
import az.sifte.core.ui.OsmMap
import az.sifte.core.ui.PrimaryButton
import az.sifte.core.ui.SecondaryButton
import az.sifte.core.ui.placeholderFor
import az.sifte.feature.detail.data.Comment
import az.sifte.feature.detail.data.FullListing
import coil3.compose.AsyncImage
import kotlinx.coroutines.launch
import org.koin.compose.viewmodel.koinViewModel

@Composable
fun ListingScreen(nav: NavController, vm: ListingViewModel = koinViewModel()) {
    val state by vm.state.collectAsStateWithLifecycle()
    val context = LocalContext.current
    val snackbar = remember { SnackbarHostState() }
    val scope = rememberCoroutineScope()
    val noApp = stringResource(R.string.detail_no_app)
    val shareTitle = stringResource(R.string.detail_share_chooser)
    val message = state.message?.let { stringResource(errorRes(it)) }

    LaunchedEffect(state.effect) {
        val effect = state.effect ?: return@LaunchedEffect
        vm.effectHandled()
        val opened = when (effect) {
            is ListingEffect.Dial -> context.startSafely(Intent(Intent.ACTION_DIAL, Uri.parse("tel:${effect.phone}")))
            is ListingEffect.OpenUrl -> context.startSafely(Intent(Intent.ACTION_VIEW, Uri.parse(effect.url)))
            is ListingEffect.Share -> context.startSafely(
                Intent.createChooser(
                    Intent(Intent.ACTION_SEND).setType("text/plain").putExtra(Intent.EXTRA_TEXT, "${effect.title}\n${effect.url}"),
                    shareTitle,
                ),
            )
            is ListingEffect.OpenChat -> { nav.navigate(ChatRoute(effect.conversationId)); true }
            ListingEffect.SignIn -> { nav.navigate(LoginRoute); true }
        }
        if (!opened) scope.launch { snackbar.showSnackbar(noApp) }
    }
    LaunchedEffect(message) {
        if (message != null) {
            vm.messageShown()
            scope.launch { snackbar.showSnackbar(message) }
        }
    }

    // Back in the app after a while, or back from editing this listing: reload without a spinner.
    RefreshWhenStale(state.loadedAt, vm::refreshQuietly)
    RefreshRequests(nav, onRequest = vm::refreshQuietly)

    val full = state.full
    Scaffold(
        containerColor = MaterialTheme.colorScheme.background,
        contentWindowInsets = WindowInsets(0, 0, 0, 0),
        snackbarHost = { SnackbarHost(snackbar, Modifier.imePadding()) },
        bottomBar = {
            if (full != null) {
                if (state.isOwner) OwnerBar(nav, full.listing.id)
                else ContactBar(full.seller.hasPhone, state.busy, onCall = vm::call, onWhatsApp = vm::whatsApp, onWrite = vm::writeMessage)
            }
        },
    ) { inner ->
        if (full == null) {
            if (state.error == null) LoadingState()
            else {
                Column(Modifier.fillMaxSize()) {
                    BackRow(onBack = { nav.popBackStack() })
                    if (state.error == DetailError.ListingNotFound) {
                        MessageState(
                            title = stringResource(R.string.detail_not_found_title),
                            body = stringResource(R.string.detail_not_found_body),
                            actionText = stringResource(R.string.detail_go_back),
                            onAction = { nav.popBackStack() },
                            icon = Icons.Outlined.Info,
                        )
                    } else {
                        SiftePullToRefresh(isRefreshing = false, onRefresh = vm::retry, modifier = Modifier.fillMaxSize()) {
                            PullableColumn { ErrorState(onRetry = vm::retry) }
                        }
                    }
                }
            }
        } else {
            // Pull down on the photos to reload the listing, its counters and comments.
            SiftePullToRefresh(
                isRefreshing = state.refreshing,
                onRefresh = vm::refresh,
                modifier = Modifier.fillMaxSize(),
                indicatorPadding = WindowInsets.statusBars.asPaddingValues(),
            ) {
                ListingContent(
                    state = state,
                    full = full,
                    bottomPadding = inner.calculateBottomPadding(),
                    nav = nav,
                    vm = vm,
                )
            }
        }
    }
}

private fun Context.startSafely(intent: Intent): Boolean = try {
    startActivity(intent); true
} catch (_: ActivityNotFoundException) {
    false
}

@Composable
private fun BackRow(onBack: () -> Unit) {
    Row(Modifier.fillMaxWidth().statusBarsPadding().padding(8.dp)) {
        IconButton(onClick = onBack, modifier = Modifier.size(52.dp)) {
            Icon(Icons.AutoMirrored.Outlined.ArrowBack, contentDescription = stringResource(R.string.detail_back), tint = SifteColors.Ink)
        }
    }
}

@Composable
private fun ListingContent(
    state: ListingUiState,
    full: FullListing,
    bottomPadding: androidx.compose.ui.unit.Dp,
    nav: NavController,
    vm: ListingViewModel,
) {
    val listing = full.listing
    var viewerIndex by rememberSaveable { mutableStateOf<Int?>(null) }
    var confirmDelete by rememberSaveable { mutableStateOf<String?>(null) }
    val lang = remember { appLanguage() }
    val specs = remember(full, lang) { specRows(full, lang) }
    val largeUrls = remember(full) { full.photos.mapNotNull { it.large } }
    val plot = remember(full) { boundaryPoints(full.details?.boundary) }
    // A like or save here also changes the list the user came from (feed counters, saved listings).
    val toggleLike = { vm.toggleLike(); nav.requestRefreshOfPrevious() }
    val toggleSave = { vm.toggleSave(); nav.requestRefreshOfPrevious() }

    LazyColumn(Modifier.fillMaxSize(), contentPadding = PaddingValues(bottom = bottomPadding + 24.dp)) {
        item(key = "photos") {
            PhotoHeader(
                full = full,
                saved = state.engagement.savedByMe,
                onBack = { nav.popBackStack() },
                onShare = vm::share,
                onSave = toggleSave,
                onReport = { nav.navigate(ReportRoute("listing", listing.id)) },
                onOpen = { index -> if (largeUrls.isNotEmpty()) viewerIndex = index },
            )
        }
        if (listing.status != "active") item(key = "status") { StatusBanner(listing.status) }
        item(key = "head") { HeadBlock(state, full, onLike = toggleLike) }
        if (specs.isNotEmpty()) item(key = "specs") {
            Section(stringResource(R.string.detail_details)) {
                specs.forEachIndexed { index, row ->
                    if (index > 0) HorizontalDivider(color = SifteColors.Line)
                    Row(Modifier.fillMaxWidth().heightIn(min = 48.dp).padding(vertical = 10.dp), verticalAlignment = Alignment.CenterVertically) {
                        Text(stringResource(specLabelRes(row.label)), color = SifteColors.Muted, fontSize = 16.sp, modifier = Modifier.weight(1f))
                        Spacer(Modifier.width(12.dp))
                        Text(specValueText(row.value), fontWeight = FontWeight.Bold, fontSize = 16.sp, color = SifteColors.Ink)
                    }
                }
            }
        }
        item(key = "description") { DescriptionBlock(state, full, onTranslate = vm::toggleTranslation) }
        val point = full.location
        if (point != null || plot.isNotEmpty()) item(key = "map") {
            Section(stringResource(R.string.detail_location)) {
                ListingMap(
                    listingId = listing.id,
                    point = point?.let { LatLng(it.lat, it.lng) },
                    plot = plot,
                )
                if (plot.isNotEmpty()) {
                    plotArea(full.details?.boundaryAreaSot)?.let { area ->
                        Spacer(Modifier.height(10.dp))
                        Text(
                            stringResource(if (area.hectares) R.string.detail_plot_area_ha else R.string.detail_plot_area_sot, area.amount),
                            color = SifteColors.FieldDark, fontSize = 17.sp, fontWeight = FontWeight.Bold,
                        )
                    }
                }
            }
        }
        item(key = "seller") { SellerCard(full) { nav.navigate(SellerRoute(full.seller.id)) } }
        item(key = "safety") {
            Row(
                Modifier.padding(horizontal = 16.dp, vertical = 8.dp).fillMaxWidth()
                    .background(SifteColors.FieldSoft, RoundedCornerShape(14.dp)).padding(14.dp),
                verticalAlignment = Alignment.CenterVertically,
            ) {
                Icon(Icons.Outlined.Info, contentDescription = null, tint = SifteColors.FieldDark)
                Spacer(Modifier.width(10.dp))
                Text(stringResource(R.string.detail_safety), color = SifteColors.FieldDark, fontSize = 16.sp)
            }
        }
        item(key = "comments-head") {
            CommentsHeader(
                state = state,
                onDraft = vm::onDraftChange,
                onSend = vm::sendComment,
                onSignIn = { nav.navigate(LoginRoute) },
            )
        }
        items(state.comments.items, key = { "c-" + it.id }) { comment ->
            CommentRow(
                comment = comment,
                canDelete = canDeleteComment(state.myId, comment, state.isOwner),
                canReport = canReportComment(state.myId, comment),
                deleting = state.comments.deletingId == comment.id,
                onDelete = { confirmDelete = comment.id },
                onReport = { nav.navigate(ReportRoute("comment", comment.id)) },
            )
        }
        item(key = "comments-foot") {
            CommentsFooter(state.comments, onMore = vm::loadMoreComments, onRetry = vm::retryComments)
        }
        if (state.similar.isNotEmpty()) item(key = "similar") {
            Column(Modifier.padding(top = 20.dp)) {
                Text(stringResource(R.string.detail_similar), style = MaterialTheme.typography.titleLarge, modifier = Modifier.padding(horizontal = 16.dp))
                Spacer(Modifier.height(10.dp))
                LazyRow(contentPadding = PaddingValues(horizontal = 16.dp), horizontalArrangement = Arrangement.spacedBy(12.dp)) {
                    items(state.similar, key = { it.id }) { card ->
                        ListingCardView(card, onClick = { nav.navigate(ListingRoute(card.id)) }, modifier = Modifier.width(200.dp))
                    }
                }
            }
        }
    }

    viewerIndex?.let { start -> PhotoViewer(largeUrls, start) { viewerIndex = null } }
    confirmDelete?.let { id ->
        AlertDialog(
            onDismissRequest = { confirmDelete = null },
            title = { Text(stringResource(R.string.detail_comment_delete_confirm)) },
            confirmButton = {
                TextButton(onClick = { confirmDelete = null; vm.deleteComment(id) }, modifier = Modifier.heightIn(min = 48.dp)) {
                    Text(stringResource(R.string.detail_comment_delete), color = SifteColors.Danger, fontSize = 16.sp)
                }
            },
            dismissButton = {
                TextButton(onClick = { confirmDelete = null }, modifier = Modifier.heightIn(min = 48.dp)) {
                    Text(stringResource(R.string.detail_close), fontSize = 16.sp)
                }
            },
        )
    }
}

/**
 * The listing's place on the map. A land plot drawn by the seller is shown as a green outline with the
 * map fitted to it; otherwise a pin at the listing's point.
 */
@Composable
private fun ListingMap(listingId: String, point: LatLng?, plot: List<LatLng>) {
    BoxWithConstraints(Modifier.fillMaxWidth().height(220.dp).clip(RoundedCornerShape(14.dp))) {
        val width = constraints.maxWidth
        val height = constraints.maxHeight
        val view = remember(plot, width, height) { plotView(plot, width, height) }
        val center = view?.center ?: point ?: return@BoxWithConstraints
        OsmMap(
            modifier = Modifier.fillMaxSize(),
            center = center,
            zoom = view?.zoom ?: 13.0,
            pins = if (view == null && point != null) listOf(MapPin(id = listingId, lat = point.lat, lng = point.lng)) else emptyList(),
            polygon = plot,
            // Flies to the plot again if a refresh brings a changed outline.
            focus = view?.center,
            focusZoom = view?.zoom ?: 13.0,
        )
    }
}

/** 4:3 photo pager with a counter and round buttons on top. */
@Composable
private fun PhotoHeader(
    full: FullListing,
    saved: Boolean,
    onBack: () -> Unit,
    onShare: () -> Unit,
    onSave: () -> Unit,
    onReport: () -> Unit,
    onOpen: (Int) -> Unit,
) {
    val photos = full.photos
    val pager = rememberPagerState { photos.size.coerceAtLeast(1) }
    var menu by remember { mutableStateOf(false) }
    Box(Modifier.fillMaxWidth().aspectRatio(4f / 3f).background(SifteColors.Line)) {
        if (photos.isEmpty()) {
            Image(
                painter = painterResource(placeholderFor(full.listing.category)),
                contentDescription = null,
                contentScale = ContentScale.Crop,
                modifier = Modifier.fillMaxSize(),
            )
        } else {
            HorizontalPager(state = pager, modifier = Modifier.fillMaxSize(), key = { photos[it].id }) { page ->
                val description = stringResource(R.string.detail_photo_of, page + 1, photos.size)
                AsyncImage(
                    model = photos[page].medium,
                    contentDescription = null,
                    placeholder = painterResource(placeholderFor(full.listing.category)),
                    error = painterResource(placeholderFor(full.listing.category)),
                    contentScale = ContentScale.Crop,
                    modifier = Modifier.fillMaxSize()
                        .semantics { contentDescription = description; role = Role.Image }
                        .clickable { onOpen(page) },
                )
            }
            if (photos.size > 1) {
                Text(
                    stringResource(R.string.detail_photo_counter, pager.currentPage + 1, photos.size),
                    color = Color.White, fontSize = 15.sp, fontWeight = FontWeight.Bold,
                    modifier = Modifier.align(Alignment.BottomEnd).padding(12.dp)
                        .background(SifteColors.Ink.copy(alpha = 0.6f), RoundedCornerShape(50))
                        .padding(horizontal = 12.dp, vertical = 5.dp),
                )
            }
        }
        Row(
            Modifier.fillMaxWidth().statusBarsPadding().padding(horizontal = 8.dp, vertical = 6.dp),
            horizontalArrangement = Arrangement.spacedBy(8.dp),
        ) {
            RoundButton(Icons.AutoMirrored.Outlined.ArrowBack, stringResource(R.string.detail_back), onBack)
            Spacer(Modifier.weight(1f))
            RoundButton(Icons.Outlined.Share, stringResource(R.string.detail_share), onShare)
            if (!full.isOwner) {
                RoundButton(
                    if (saved) Icons.Filled.Bookmark else Icons.Outlined.BookmarkBorder,
                    stringResource(if (saved) R.string.detail_unsave else R.string.detail_save),
                    onSave,
                    tint = if (saved) SifteColors.Wheat else Color.White,
                )
                Box {
                    RoundButton(Icons.Filled.MoreVert, stringResource(R.string.detail_more), { menu = true })
                    DropdownMenu(expanded = menu, onDismissRequest = { menu = false }) {
                        DropdownMenuItem(
                            text = { Text(stringResource(R.string.detail_report_listing), fontSize = 16.sp) },
                            leadingIcon = { Icon(Icons.Outlined.Flag, contentDescription = null, tint = SifteColors.Danger) },
                            onClick = { menu = false; onReport() },
                            modifier = Modifier.heightIn(min = 52.dp),
                        )
                    }
                }
            }
        }
    }
}

@Composable
private fun RoundButton(icon: ImageVector, description: String, onClick: () -> Unit, tint: Color = Color.White) {
    IconButton(
        onClick = onClick,
        modifier = Modifier.size(48.dp).background(SifteColors.Ink.copy(alpha = 0.55f), CircleShape),
    ) {
        Icon(icon, contentDescription = description, tint = tint)
    }
}

@Composable
private fun StatusBanner(status: String) {
    val (title, body, color) = when (status) {
        "pending" -> Triple(R.string.detail_status_pending_title, R.string.detail_status_pending_body, SifteColors.Wheat)
        "rejected" -> Triple(R.string.detail_status_rejected_title, R.string.detail_status_rejected_body, SifteColors.Danger)
        "sold" -> Triple(R.string.detail_status_sold_title, R.string.detail_status_sold_body, SifteColors.Ink2)
        else -> Triple(R.string.detail_status_archived_title, R.string.detail_status_archived_body, SifteColors.Muted)
    }
    Column(
        Modifier.padding(start = 16.dp, end = 16.dp, top = 14.dp).fillMaxWidth()
            .border(BorderStroke(1.5.dp, color), RoundedCornerShape(14.dp))
            .background(Color.White, RoundedCornerShape(14.dp)).padding(14.dp),
    ) {
        Text(stringResource(title), fontWeight = FontWeight.ExtraBold, fontSize = 17.sp, color = SifteColors.Ink)
        Spacer(Modifier.height(4.dp))
        Text(stringResource(body), fontSize = 16.sp, color = SifteColors.Ink2)
    }
}

@Composable
private fun HeadBlock(state: ListingUiState, full: FullListing, onLike: () -> Unit) {
    val l = full.listing
    val lang = remember { appLanguage() }
    Column(Modifier.padding(horizontal = 16.dp, vertical = 14.dp)) {
        Row(horizontalArrangement = Arrangement.spacedBy(6.dp), verticalAlignment = Alignment.CenterVertically) {
            if (l.isVip) Badge(stringResource(R.string.detail_vip), SifteColors.Wheat, SifteColors.Ink)
            Badge(
                stringResource(if (l.dealType == "rent") R.string.detail_rent else R.string.detail_sale),
                if (l.dealType == "rent") SifteColors.Field else SifteColors.FieldDark,
            )
            val typeName = full.otherText ?: full.type?.let { if (lang == "ru") it.nameRu ?: it.nameAz else it.nameAz ?: it.nameRu }
            if (!typeName.isNullOrBlank()) Badge(typeName, SifteColors.FieldSoft, SifteColors.FieldDark)
        }
        Spacer(Modifier.height(10.dp))
        Text(l.title, style = MaterialTheme.typography.headlineMedium, fontSize = 24.sp, lineHeight = 29.sp, color = SifteColors.Ink)
        Spacer(Modifier.height(10.dp))
        Row(verticalAlignment = Alignment.Bottom) {
            Column(Modifier.weight(1f)) {
                Text(
                    mainPriceText(l.priceTotalQ, l.priceUnitQ, l.unit, l.quantity),
                    style = MaterialTheme.typography.displaySmall, color = SifteColors.Ink,
                )
                unitPriceText(l.priceUnitQ, l.unit, l.quantity)?.let {
                    Text(it, color = SifteColors.Field, fontWeight = FontWeight.Bold, fontSize = 18.sp)
                }
            }
            LikeButton(liked = state.engagement.likedByMe, count = state.engagement.likes, enabled = l.status == "active" || state.engagement.likedByMe, onClick = onLike)
        }
        Spacer(Modifier.height(12.dp))
        val place = listOfNotNull(l.village?.takeIf { it.isNotBlank() }, state.districtName).joinToString(", ")
        if (place.isNotEmpty()) InfoLine(Icons.Outlined.LocationOn, place)
        val age = parseIsoMillis(l.createdAt)?.let { ageOf(it, System.currentTimeMillis()) }
        Row(horizontalArrangement = Arrangement.spacedBy(16.dp)) {
            if (age != null) InfoLine(Icons.Outlined.Schedule, ageText(age))
            val views = maxOf(state.engagement.viewsCount, l.viewsCount)
            InfoLine(Icons.Outlined.Visibility, pluralStringResource(R.plurals.detail_views, views, formatCount(views)))
        }
    }
}

@Composable
private fun InfoLine(icon: ImageVector, text: String) {
    Row(Modifier.padding(vertical = 3.dp), verticalAlignment = Alignment.CenterVertically) {
        Icon(icon, contentDescription = null, tint = SifteColors.Muted, modifier = Modifier.size(20.dp))
        Spacer(Modifier.width(6.dp))
        Text(text, color = SifteColors.Ink2, fontSize = 16.sp)
    }
}

@Composable
private fun LikeButton(liked: Boolean, count: Int, enabled: Boolean, onClick: () -> Unit) {
    val description = stringResource(if (liked) R.string.detail_unlike else R.string.detail_like) + ". " +
        pluralStringResource(R.plurals.detail_likes, count, count)
    Surface(
        onClick = onClick,
        enabled = enabled,
        shape = RoundedCornerShape(50),
        color = if (liked) SifteColors.FieldSoft else Color.White,
        border = BorderStroke(1.5.dp, if (liked) SifteColors.Field else SifteColors.Line),
        modifier = Modifier.heightIn(min = 48.dp).semantics(mergeDescendants = true) { contentDescription = description; role = Role.Button },
    ) {
        Row(Modifier.padding(horizontal = 16.dp, vertical = 10.dp), verticalAlignment = Alignment.CenterVertically) {
            Icon(
                if (liked) Icons.Filled.Favorite else Icons.Outlined.FavoriteBorder,
                contentDescription = null,
                tint = if (liked) SifteColors.Danger else SifteColors.Ink,
            )
            Spacer(Modifier.width(6.dp))
            Text(formatCount(count), fontWeight = FontWeight.Bold, fontSize = 16.sp, color = SifteColors.Ink)
        }
    }
}

@Composable
private fun Section(title: String, content: @Composable ColumnScope.() -> Unit) {
    Column(
        Modifier.padding(horizontal = 16.dp, vertical = 8.dp).fillMaxWidth()
            .background(Color.White, RoundedCornerShape(18.dp))
            .border(1.dp, SifteColors.Line, RoundedCornerShape(18.dp))
            .padding(16.dp),
    ) {
        Text(title, style = MaterialTheme.typography.titleLarge, color = SifteColors.Ink)
        Spacer(Modifier.height(8.dp))
        content()
    }
}

@Composable
private fun DescriptionBlock(state: ListingUiState, full: FullListing, onTranslate: () -> Unit) {
    val shown = if (state.showTranslation) state.translation else null
    val text = shown?.text ?: full.listing.description
    Section(stringResource(R.string.detail_description)) {
        if (shown != null) {
            Text(stringResource(R.string.detail_translated_note), color = SifteColors.Muted, fontSize = 14.sp)
            Spacer(Modifier.height(4.dp))
        }
        Text(
            text.ifBlank { stringResource(R.string.detail_no_description) },
            style = MaterialTheme.typography.bodyLarge,
            color = if (text.isBlank()) SifteColors.Muted else SifteColors.Ink,
        )
        if (state.canTranslate) {
            Spacer(Modifier.height(8.dp))
            TextButton(onClick = onTranslate, enabled = !state.translating, modifier = Modifier.heightIn(min = 48.dp)) {
                if (state.translating) CircularProgressIndicator(Modifier.size(18.dp), color = SifteColors.Field, strokeWidth = 2.dp)
                else Icon(Icons.Outlined.Translate, contentDescription = null, tint = SifteColors.Field)
                Spacer(Modifier.width(8.dp))
                Text(
                    stringResource(
                        when {
                            state.translating -> R.string.detail_translating
                            state.showTranslation -> R.string.detail_show_original
                            else -> R.string.detail_translate
                        },
                    ),
                    color = SifteColors.Field, fontWeight = FontWeight.Bold, fontSize = 16.sp,
                )
            }
        }
    }
}

@Composable
private fun SellerCard(full: FullListing, onOpen: () -> Unit) {
    val seller = full.seller
    Section(stringResource(R.string.detail_seller)) {
        Row(
            Modifier.fillMaxWidth().clip(RoundedCornerShape(12.dp)).clickable(onClick = onOpen).padding(vertical = 6.dp),
            verticalAlignment = Alignment.CenterVertically,
        ) {
            Avatar(seller.avatarUrl, 56)
            Spacer(Modifier.width(12.dp))
            Column(Modifier.weight(1f)) {
                Text(
                    seller.name?.takeIf { it.isNotBlank() } ?: stringResource(R.string.detail_user),
                    fontWeight = FontWeight.ExtraBold, fontSize = 18.sp, color = SifteColors.Ink,
                    maxLines = 1, overflow = TextOverflow.Ellipsis,
                )
                if (seller.verifiedLevel > 0) VerifiedMark()
                yearOf(seller.memberSince)?.let {
                    Text(stringResource(R.string.detail_member_since, it), color = SifteColors.Muted, fontSize = 16.sp)
                }
            }
        }
        Spacer(Modifier.height(8.dp))
        SecondaryButton(
            text = stringResource(R.string.detail_all_listings),
            onClick = onOpen,
            modifier = Modifier.fillMaxWidth(),
        )
    }
}

@Composable
fun VerifiedMark() {
    Row(verticalAlignment = Alignment.CenterVertically) {
        Icon(Icons.Outlined.Verified, contentDescription = null, tint = SifteColors.Verify, modifier = Modifier.size(18.dp))
        Spacer(Modifier.width(4.dp))
        Text(stringResource(R.string.detail_verified), color = SifteColors.Verify, fontWeight = FontWeight.Bold, fontSize = 16.sp)
    }
}

@Composable
fun Avatar(url: String?, sizeDp: Int) {
    Box(
        Modifier.size(sizeDp.dp).clip(CircleShape).background(SifteColors.FieldSoft),
        contentAlignment = Alignment.Center,
    ) {
        Icon(Icons.Outlined.Person, contentDescription = null, tint = SifteColors.FieldDark, modifier = Modifier.size((sizeDp * 0.55f).dp))
        if (!url.isNullOrBlank()) {
            AsyncImage(model = url, contentDescription = null, contentScale = ContentScale.Crop, modifier = Modifier.fillMaxSize())
        }
    }
}

@Composable
private fun CommentsHeader(state: ListingUiState, onDraft: (String) -> Unit, onSend: () -> Unit, onSignIn: () -> Unit) {
    val count = maxOf(state.engagement.comments, state.comments.items.size)
    Column(Modifier.padding(start = 16.dp, end = 16.dp, top = 16.dp)) {
        Text(stringResource(R.string.detail_comments_title, count), style = MaterialTheme.typography.titleLarge, color = SifteColors.Ink)
        Spacer(Modifier.height(10.dp))
        when {
            !state.canComment -> Text(stringResource(R.string.detail_comments_closed), color = SifteColors.Muted, fontSize = 16.sp)
            !state.signedIn -> SecondaryButton(
                text = stringResource(R.string.detail_comment_sign_in),
                onClick = onSignIn,
                modifier = Modifier.fillMaxWidth(),
            )
            else -> {
                val draft = state.comments.draft
                OutlinedTextField(
                    value = draft,
                    onValueChange = onDraft,
                    modifier = Modifier.fillMaxWidth(),
                    placeholder = { Text(stringResource(R.string.detail_comment_hint), fontSize = 16.sp) },
                    textStyle = MaterialTheme.typography.bodyLarge,
                    minLines = 2,
                    maxLines = 5,
                    enabled = !state.comments.sending,
                    shape = RoundedCornerShape(14.dp),
                    colors = OutlinedTextFieldDefaults.colors(
                        focusedBorderColor = SifteColors.Field,
                        unfocusedBorderColor = SifteColors.Line,
                        focusedContainerColor = Color.White,
                        unfocusedContainerColor = Color.White,
                    ),
                    supportingText = {
                        Text(stringResource(R.string.detail_comment_counter, draft.length, COMMENT_MAX), color = SifteColors.Muted, fontSize = 13.sp)
                    },
                )
                PrimaryButton(
                    text = stringResource(R.string.detail_comment_send),
                    onClick = onSend,
                    enabled = commentIsSendable(draft),
                    loading = state.comments.sending,
                    icon = Icons.AutoMirrored.Outlined.Send,
                )
            }
        }
        Spacer(Modifier.height(8.dp))
    }
}

@Composable
private fun CommentRow(
    comment: Comment,
    canDelete: Boolean,
    canReport: Boolean,
    deleting: Boolean,
    onDelete: () -> Unit,
    onReport: () -> Unit,
) {
    val author = comment.author
    val name = when {
        author.deleted -> stringResource(R.string.detail_deleted_user)
        author.name.isNullOrBlank() -> stringResource(R.string.detail_user)
        else -> author.name
    }
    Column(Modifier.padding(start = if (comment.parentId != null) 40.dp else 16.dp, end = 16.dp, top = 10.dp)) {
        Row(verticalAlignment = Alignment.Top) {
            Avatar(author.avatarUrl, 40)
            Spacer(Modifier.width(10.dp))
            Column(Modifier.weight(1f)) {
                Row(verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(6.dp)) {
                    Text(name, fontWeight = FontWeight.Bold, fontSize = 16.sp, color = SifteColors.Ink, maxLines = 1, overflow = TextOverflow.Ellipsis, modifier = Modifier.weight(1f, fill = false))
                    if (author.isSeller) Badge(stringResource(R.string.detail_seller_tag), SifteColors.Field)
                    if (author.verifiedLevel > 0) Icon(Icons.Outlined.Verified, contentDescription = stringResource(R.string.detail_verified), tint = SifteColors.Verify, modifier = Modifier.size(18.dp))
                }
                parseIsoMillis(comment.createdAt)?.let {
                    Text(ageText(ageOf(it, System.currentTimeMillis())), color = SifteColors.Muted, fontSize = 14.sp)
                }
                Spacer(Modifier.height(4.dp))
                Text(comment.body, style = MaterialTheme.typography.bodyLarge, color = SifteColors.Ink)
                if (canDelete || canReport) {
                    Row(horizontalArrangement = Arrangement.spacedBy(4.dp)) {
                        if (canDelete) {
                            CommentAction(Icons.Outlined.Delete, stringResource(R.string.detail_comment_delete), SifteColors.Danger, enabled = !deleting, onClick = onDelete)
                        }
                        if (canReport) {
                            CommentAction(Icons.Outlined.Flag, stringResource(R.string.detail_comment_report), SifteColors.Muted, enabled = true, onClick = onReport)
                        }
                    }
                }
            }
        }
    }
}

@Composable
private fun RowScope.CommentAction(icon: ImageVector, label: String, color: Color, enabled: Boolean, onClick: () -> Unit) {
    TextButton(onClick = onClick, enabled = enabled, modifier = Modifier.heightIn(min = 48.dp)) {
        Icon(icon, contentDescription = null, tint = color, modifier = Modifier.size(18.dp))
        Spacer(Modifier.width(4.dp))
        Text(label, color = color, fontSize = 16.sp, fontWeight = FontWeight.SemiBold)
    }
}

@Composable
private fun CommentsFooter(comments: CommentsState, onMore: () -> Unit, onRetry: () -> Unit) {
    Box(Modifier.fillMaxWidth().padding(horizontal = 16.dp, vertical = 8.dp), contentAlignment = Alignment.Center) {
        when {
            comments.loading -> CircularProgressIndicator(Modifier.size(28.dp), color = SifteColors.Field)
            comments.failed -> Column(horizontalAlignment = Alignment.CenterHorizontally) {
                Text(stringResource(R.string.detail_comments_error), color = SifteColors.Muted, fontSize = 16.sp)
                TextButton(onClick = onRetry, modifier = Modifier.heightIn(min = 48.dp)) {
                    Text(stringResource(R.string.detail_retry), color = SifteColors.Field, fontWeight = FontWeight.Bold, fontSize = 16.sp)
                }
            }
            comments.nextCursor != null -> SecondaryButton(stringResource(R.string.detail_load_more), onMore, Modifier.fillMaxWidth())
            comments.items.isEmpty() -> Text(stringResource(R.string.detail_no_comments), color = SifteColors.Muted, fontSize = 16.sp, modifier = Modifier.fillMaxWidth())
        }
    }
}

/** Zəng et / WhatsApp / Yaz. "Zəng et" is the main action; a seller without a number gets only "Satıcıya yaz". */
@Composable
private fun ContactBar(hasPhone: Boolean, busy: ContactAction?, onCall: () -> Unit, onWhatsApp: () -> Unit, onWrite: () -> Unit) {
    BarSurface {
        if (hasPhone) {
            BarButton(Icons.Filled.Call, stringResource(R.string.detail_call), primary = true, loading = busy == ContactAction.Phone, enabled = busy == null, onClick = onCall)
            BarButton(Icons.AutoMirrored.Outlined.Chat, stringResource(R.string.detail_whatsapp), primary = false, loading = busy == ContactAction.WhatsApp, enabled = busy == null, onClick = onWhatsApp)
        }
        BarButton(Icons.Outlined.Forum, stringResource(if (hasPhone) R.string.detail_write else R.string.detail_write_seller), primary = !hasPhone, loading = busy == ContactAction.Chat, enabled = busy == null, onClick = onWrite)
    }
}

@Composable
private fun OwnerBar(nav: NavController, listingId: String) {
    BarSurface {
        BarButton(Icons.Outlined.BarChart, stringResource(R.string.detail_stats), primary = false, loading = false, enabled = true) {
            nav.navigate(MyListingStatsRoute(listingId))
        }
        BarButton(Icons.Outlined.Edit, stringResource(R.string.detail_edit), primary = true, loading = false, enabled = true) {
            nav.navigate(EditListingRoute(listingId))
        }
    }
}

@Composable
private fun BarSurface(content: @Composable RowScope.() -> Unit) {
    Surface(color = Color.White, shadowElevation = 8.dp) {
        Column {
            HorizontalDivider(color = SifteColors.Line)
            Row(
                Modifier.fillMaxWidth().navigationBarsPadding().padding(horizontal = 12.dp, vertical = 10.dp),
                horizontalArrangement = Arrangement.spacedBy(8.dp),
                content = content,
            )
        }
    }
}

@Composable
private fun RowScope.BarButton(icon: ImageVector, label: String, primary: Boolean, loading: Boolean, enabled: Boolean, onClick: () -> Unit) {
    val container = if (primary) SifteColors.Field else Color.White
    val contentColor = if (primary) Color.White else SifteColors.Ink
    Surface(
        onClick = onClick,
        enabled = enabled,
        modifier = Modifier.weight(1f).heightIn(min = 60.dp),
        shape = RoundedCornerShape(16.dp),
        color = container,
        contentColor = contentColor,
        border = if (primary) null else BorderStroke(1.5.dp, SifteColors.Line),
    ) {
        Column(Modifier.padding(vertical = 8.dp, horizontal = 4.dp), horizontalAlignment = Alignment.CenterHorizontally, verticalArrangement = Arrangement.Center) {
            if (loading) CircularProgressIndicator(Modifier.size(22.dp), color = contentColor, strokeWidth = 2.5.dp)
            else Icon(icon, contentDescription = null, tint = if (primary) Color.White else SifteColors.Field)
            Spacer(Modifier.height(2.dp))
            Text(label, fontWeight = FontWeight.Bold, fontSize = 16.sp, maxLines = 1, overflow = TextOverflow.Ellipsis, color = contentColor)
        }
    }
}

