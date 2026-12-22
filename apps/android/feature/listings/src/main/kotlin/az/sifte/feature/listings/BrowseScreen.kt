package az.sifte.feature.listings

import android.content.ActivityNotFoundException
import android.content.Intent
import android.net.Uri
import androidx.compose.animation.AnimatedVisibility
import androidx.compose.animation.fadeIn
import androidx.compose.animation.fadeOut
import androidx.compose.foundation.BorderStroke
import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.imePadding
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
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.lazy.LazyRow
import androidx.compose.foundation.lazy.grid.GridCells
import androidx.compose.foundation.lazy.grid.GridItemSpan
import androidx.compose.foundation.lazy.grid.LazyGridScope
import androidx.compose.foundation.lazy.grid.LazyVerticalGrid
import androidx.compose.foundation.lazy.grid.items
import androidx.compose.foundation.lazy.grid.rememberLazyGridState
import androidx.compose.foundation.lazy.items
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.text.KeyboardActions
import androidx.compose.foundation.text.KeyboardOptions
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.outlined.Add
import androidx.compose.material.icons.outlined.BookmarkAdd
import androidx.compose.material.icons.outlined.Close
import androidx.compose.material.icons.outlined.CloudOff
import androidx.compose.material.icons.outlined.Eco
import androidx.compose.material.icons.outlined.EmojiNature
import androidx.compose.material.icons.outlined.Grain
import androidx.compose.material.icons.outlined.Grass
import androidx.compose.material.icons.outlined.KeyboardArrowUp
import androidx.compose.material.icons.outlined.LocalDrink
import androidx.compose.material.icons.outlined.Map
import androidx.compose.material.icons.outlined.Park
import androidx.compose.material.icons.outlined.Pets
import androidx.compose.material.icons.outlined.Phone
import androidx.compose.material.icons.outlined.Place
import androidx.compose.material.icons.outlined.Search
import androidx.compose.material.icons.outlined.SearchOff
import androidx.compose.material.icons.outlined.Tune
import androidx.compose.material.icons.outlined.Egg
import androidx.compose.material3.AlertDialog
import androidx.compose.material3.Button
import androidx.compose.material3.ButtonDefaults
import androidx.compose.material3.CircularProgressIndicator
import androidx.compose.material3.ExperimentalMaterial3Api
import androidx.compose.material3.FloatingActionButton
import androidx.compose.material3.Icon
import androidx.compose.material3.IconButton
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.OutlinedButton
import androidx.compose.material3.OutlinedTextField
import androidx.compose.material3.OutlinedTextFieldDefaults
import androidx.compose.material3.SnackbarDuration
import androidx.compose.material3.SnackbarHost
import androidx.compose.material3.SnackbarHostState
import androidx.compose.material3.SnackbarResult
import androidx.compose.material3.Surface
import androidx.compose.material3.Text
import androidx.compose.material3.TextButton
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.derivedStateOf
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.runtime.rememberCoroutineScope
import androidx.compose.runtime.setValue
import androidx.compose.runtime.snapshotFlow
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.vector.ImageVector
import androidx.compose.ui.layout.ContentScale
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.platform.LocalFocusManager
import androidx.compose.ui.platform.LocalResources
import androidx.compose.ui.res.painterResource
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.input.ImeAction
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import androidx.lifecycle.compose.collectAsStateWithLifecycle
import androidx.navigation.NavController
import az.sifte.core.designsystem.SifteColors
import az.sifte.core.model.Category
import az.sifte.core.model.ListingCard
import az.sifte.core.navigation.BrowseMapRoute
import az.sifte.core.navigation.ListingRoute
import az.sifte.core.navigation.LoginRoute
import az.sifte.core.navigation.PostRoute
import az.sifte.core.navigation.SavedSearchesRoute
import az.sifte.core.navigation.SearchRoute
import az.sifte.core.ui.ChipRow
import az.sifte.core.ui.InboxButton
import az.sifte.core.ui.SifteTopBar
import az.sifte.core.ui.ListingCardView
import az.sifte.core.ui.MessageState
import az.sifte.core.ui.PrimaryButton
import az.sifte.core.ui.Segmented
import az.sifte.core.ui.clientConfig
import az.sifte.core.ui.placeholderFor
import az.sifte.core.ui.unitLabel
import coil3.compose.AsyncImage
import kotlinx.coroutines.launch
import org.koin.compose.viewmodel.koinViewModel
import org.koin.core.parameter.parametersOf

/** Entry of a browse tab: one view model per tab, kept by the tab's back stack entry. */
@Composable
internal fun BrowseRoute(tab: BrowseTab, nav: NavController) {
    val vm: BrowseViewModel = koinViewModel(key = "browse-${tab.name}", parameters = { parametersOf(tab) })
    val state by vm.state.collectAsStateWithLifecycle()
    BrowseScreen(state, vm, nav)
}

@OptIn(ExperimentalMaterial3Api::class)
@Composable
private fun BrowseScreen(state: BrowseUiState, vm: BrowseViewModel, nav: NavController) {
    val gridState = rememberLazyGridState()
    val scope = rememberCoroutineScope()
    val snackbar = remember { SnackbarHostState() }
    val resources = LocalResources.current
    val context = LocalContext.current
    var showFilters by rememberSaveable { mutableStateOf(false) }
    var showSave by rememberSaveable { mutableStateOf(false) }
    val headerCount = 2 // tab header + "save search" row
    val columns = if (state.tab == BrowseTab.Services) 1 else 2

    // Next page when the user nears the end of the grid.
    LaunchedEffect(gridState) {
        snapshotFlow { gridState.layoutInfo.let { (it.visibleItemsInfo.lastOrNull()?.index ?: 0) to it.totalItemsCount } }
            .collect { (last, total) -> if (total > 0 && last >= total - 4) vm.loadMore() }
    }
    // New filters start again from the top.
    LaunchedEffect(state.filters) { if (gridState.firstVisibleItemIndex > 0) gridState.scrollToItem(0) }

    LaunchedEffect(state.notice) {
        val notice = state.notice ?: return@LaunchedEffect
        // Marking the notice as shown restarts this effect, so the snackbar runs in the screen's scope.
        vm.noticeShown()
        scope.launch {
            when (notice) {
                BrowseNotice.SearchSaved -> {
                    val result = snackbar.showSnackbar(
                        resources.getString(R.string.listings_saved_done),
                        actionLabel = resources.getString(R.string.listings_saved_open),
                        duration = SnackbarDuration.Short,
                    )
                    if (result == SnackbarResult.ActionPerformed) nav.navigate(SavedSearchesRoute)
                }
                is BrowseNotice.Failed -> snackbar.showSnackbar(resources.getString(errorText(notice.error)))
            }
        }
    }

    val phones = clientConfig().login.phone
    LaunchedEffect(state.dialPhone) {
        val phone = state.dialPhone ?: return@LaunchedEffect
        vm.dialHandled()
        try {
            context.startActivity(Intent(Intent.ACTION_DIAL, Uri.fromParts("tel", phone, null)))
        } catch (_: ActivityNotFoundException) {
            scope.launch { snackbar.showSnackbar(resources.getString(R.string.listings_no_dialer, phone)) }
        }
    }

    val showScrollTop by remember { derivedStateOf { gridState.firstVisibleItemIndex >= headerCount + 6 } }

    // Fresh after a while away, after posting, and when another screen changed a listing.
    RefreshWhenStale(state.loadedAt, vm::refreshQuietly)
    RefreshRequests(nav, onRequest = vm::refreshQuietly)

    Box(Modifier.fillMaxSize().background(SifteColors.Ground)) {
        Column(Modifier.fillMaxSize()) {
            SifteTopBar(title = stringResource(titleFor(state.tab))) {
                Button(
                    onClick = { nav.navigate(PostRoute) },
                    shape = RoundedCornerShape(14.dp),
                    colors = ButtonDefaults.buttonColors(containerColor = SifteColors.Wheat, contentColor = SifteColors.Ink),
                    contentPadding = PaddingValues(horizontal = 12.dp),
                    modifier = Modifier.heightIn(min = 48.dp),
                ) {
                    Icon(Icons.Outlined.Add, contentDescription = null, modifier = Modifier.size(20.dp))
                    Spacer(Modifier.width(4.dp))
                    Text(stringResource(R.string.listings_post), fontSize = 15.sp, fontWeight = FontWeight.Bold, maxLines = 1)
                }
                InboxButton(nav)
            }

            SearchField(state.queryText, vm::onQueryChange, vm::submitQuery)

            Row(
                Modifier.fillMaxWidth().padding(horizontal = 16.dp, vertical = 8.dp),
                horizontalArrangement = Arrangement.spacedBy(10.dp),
            ) {
                ToolButton(
                    text = stringResource(R.string.listings_filter),
                    icon = Icons.Outlined.Tune,
                    count = state.filters.activeCount,
                    onClick = { vm.ensureDistricts(); showFilters = true },
                    modifier = Modifier.weight(1f),
                )
                ToolButton(
                    text = stringResource(R.string.listings_map),
                    icon = Icons.Outlined.Map,
                    onClick = { nav.navigate(BrowseMapRoute(state.filters.category.api)) },
                    modifier = Modifier.weight(1f),
                )
            }

            SiftePullToRefresh(
                isRefreshing = state.status == LoadStatus.Refreshing,
                onRefresh = vm::refresh,
                modifier = Modifier.weight(1f).fillMaxWidth(),
            ) {
                LazyVerticalGrid(
                    columns = GridCells.Fixed(columns),
                    state = gridState,
                    contentPadding = PaddingValues(start = 12.dp, end = 12.dp, top = 4.dp, bottom = 96.dp),
                    horizontalArrangement = Arrangement.spacedBy(10.dp),
                    verticalArrangement = Arrangement.spacedBy(10.dp),
                    modifier = Modifier.fillMaxSize(),
                ) {
                    tabHeader(state, vm)
                    fullSpan("save") {
                        if (state.filters.isFiltered) {
                            TextButton(
                                onClick = { if (state.signedIn) showSave = true else nav.navigate(LoginRoute) },
                                enabled = !state.saving,
                                modifier = Modifier.fillMaxWidth().heightIn(min = 48.dp),
                            ) {
                                Icon(Icons.Outlined.BookmarkAdd, contentDescription = null, tint = SifteColors.Field)
                                Spacer(Modifier.width(8.dp))
                                Text(stringResource(R.string.listings_save_search), color = SifteColors.Field, fontSize = 16.sp, fontWeight = FontWeight.Bold)
                            }
                        } else {
                            Spacer(Modifier.height(0.dp))
                        }
                    }
                    when {
                        state.status == LoadStatus.Loading -> fullSpan("loading") {
                            Box(Modifier.fillMaxWidth().heightIn(min = 320.dp), contentAlignment = Alignment.Center) {
                                CircularProgressIndicator(color = SifteColors.Field)
                            }
                        }
                        state.status == LoadStatus.Error -> fullSpan("error") {
                            Box(Modifier.fillMaxWidth().heightIn(min = 360.dp)) {
                                MessageState(
                                    title = stringResource(R.string.listings_error_title),
                                    body = stringResource(errorText(state.error ?: ListingsError.Server)),
                                    actionText = stringResource(R.string.listings_retry),
                                    onAction = vm::retry,
                                    icon = Icons.Outlined.CloudOff,
                                )
                            }
                        }
                        state.isEmpty -> fullSpan("empty") {
                            Box(Modifier.fillMaxWidth().heightIn(min = 360.dp)) {
                                if (state.filters.isFiltered) {
                                    Column(horizontalAlignment = Alignment.CenterHorizontally) {
                                        Box(Modifier.fillMaxWidth().heightIn(min = 300.dp)) {
                                            MessageState(
                                                title = stringResource(R.string.listings_empty_filtered_title),
                                                body = stringResource(R.string.listings_empty_filtered_body),
                                                actionText = stringResource(R.string.listings_clear_filters),
                                                onAction = vm::clearFilters,
                                                icon = Icons.Outlined.SearchOff,
                                            )
                                        }
                                        // The words may match in another tab: search every category with the same text.
                                        val words = state.queryText.trim()
                                        if (words.isNotEmpty()) {
                                            TextButton(
                                                onClick = { nav.navigate(SearchRoute(words)) },
                                                modifier = Modifier.heightIn(min = 48.dp),
                                            ) {
                                                Icon(Icons.Outlined.Search, contentDescription = null, tint = SifteColors.Field)
                                                Spacer(Modifier.width(8.dp))
                                                Text(stringResource(R.string.listings_search_everywhere), color = SifteColors.Field, fontSize = 16.sp, fontWeight = FontWeight.Bold)
                                            }
                                        }
                                    }
                                } else {
                                    MessageState(
                                        title = stringResource(R.string.listings_empty_title),
                                        body = stringResource(R.string.listings_empty_body),
                                        actionText = stringResource(R.string.listings_post),
                                        onAction = { nav.navigate(PostRoute) },
                                        icon = Icons.Outlined.SearchOff,
                                    )
                                }
                            }
                        }
                        else -> {
                            if (state.tab == BrowseTab.Services) {
                                items(state.list.items, key = { it.id }) { item ->
                                    ServiceCard(
                                        item = item,
                                        districtName = state.districtName(item.districtId),
                                        calling = state.contactLoadingId == item.id,
                                        onOpen = { nav.navigate(ListingRoute(item.id)) },
                                        onCall = if (phones) ({ vm.contact(item.id) }) else null,
                                    )
                                }
                            } else {
                                items(state.list.items, key = { it.id }) { item ->
                                    ListingCardView(item, onClick = { nav.navigate(ListingRoute(item.id)) })
                                }
                            }
                            fullSpan("footer") { ListFooter(state, vm::loadMore) }
                        }
                    }
                }
            }
        }

        AnimatedVisibility(
            visible = showScrollTop,
            enter = fadeIn(),
            exit = fadeOut(),
            modifier = Modifier.align(Alignment.BottomEnd).padding(16.dp),
        ) {
            FloatingActionButton(
                onClick = { scope.launch { gridState.animateScrollToItem(0) } },
                containerColor = Color.White,
                contentColor = SifteColors.Field,
                shape = CircleShape,
            ) {
                Icon(Icons.Outlined.KeyboardArrowUp, contentDescription = stringResource(R.string.listings_scroll_top), modifier = Modifier.size(30.dp))
            }
        }

        SnackbarHost(snackbar, Modifier.align(Alignment.BottomCenter).imePadding().padding(16.dp))
    }

    if (showFilters) {
        FilterSheet(
            state = state,
            onApply = { vm.applyFilters(it); showFilters = false },
            onDismiss = { showFilters = false },
        )
    }

    if (showSave) {
        SaveSearchDialog(
            initial = defaultLabel(state),
            onSave = { label -> vm.saveSearch(label); showSave = false },
            onDismiss = { showSave = false },
        )
    }
}

private fun LazyGridScope.fullSpan(key: String, content: @Composable () -> Unit) {
    item(key = key, span = { GridItemSpan(maxLineSpan) }) { content() }
}

/** Tab-specific choices above the grid; always exactly one item so the scroll-to-top threshold stays simple. */
private fun LazyGridScope.tabHeader(state: BrowseUiState, vm: BrowseViewModel) {
    fullSpan("header") {
        when (state.tab) {
            BrowseTab.LandMachinery -> Column(verticalArrangement = Arrangement.spacedBy(10.dp)) {
                Segmented(
                    options = listOf(
                        Category.Land to stringResource(R.string.listings_land),
                        Category.Machinery to stringResource(R.string.listings_machinery),
                    ),
                    selected = state.filters.category,
                    onSelect = vm::setCategory,
                )
                ChipRow(
                    options = DealType.entries.map { it to stringResource(dealLabel(it)) },
                    selected = state.filters.dealType,
                    onSelect = vm::setDealType,
                    contentPadding = PaddingValues(horizontal = 2.dp),
                )
            }
            BrowseTab.Market -> Column(verticalArrangement = Arrangement.spacedBy(10.dp)) {
                LazyRow(horizontalArrangement = Arrangement.spacedBy(8.dp), contentPadding = PaddingValues(horizontal = 2.dp)) {
                    items(MarketTile.entries, key = { it.name }) { tile ->
                        MarketTileView(tile, selected = state.filters.tile == tile, onClick = { vm.selectTile(tile) })
                    }
                }
                ChipRow(
                    options = listOf(
                        Wholesale.All to stringResource(R.string.listings_all),
                        Wholesale.Wholesale to stringResource(R.string.listings_wholesale),
                        Wholesale.Retail to stringResource(R.string.listings_retail),
                    ),
                    selected = state.filters.wholesale,
                    onSelect = vm::setWholesale,
                    contentPadding = PaddingValues(horizontal = 2.dp),
                )
            }
            BrowseTab.Services -> {
                val russian = isRussian()
                ChipRow(
                    options = listOf<Pair<Int?, String>>(null to stringResource(R.string.listings_all)) +
                        state.types.map { it.id to it.name(russian) },
                    selected = state.filters.typeId,
                    onSelect = vm::setTypeId,
                    contentPadding = PaddingValues(horizontal = 2.dp),
                )
            }
        }
    }
}

@Composable
private fun SearchField(text: String, onChange: (String) -> Unit, onSubmit: () -> Unit) {
    val focus = LocalFocusManager.current
    OutlinedTextField(
        value = text,
        onValueChange = onChange,
        placeholder = { Text(stringResource(R.string.listings_search_hint), maxLines = 1, overflow = TextOverflow.Ellipsis) },
        leadingIcon = { Icon(Icons.Outlined.Search, contentDescription = null) },
        trailingIcon = {
            if (text.isNotEmpty()) {
                IconButton(onClick = { onChange(""); onSubmit() }) {
                    Icon(Icons.Outlined.Close, contentDescription = stringResource(R.string.listings_search_clear))
                }
            }
        },
        singleLine = true,
        keyboardOptions = KeyboardOptions(imeAction = ImeAction.Search),
        keyboardActions = KeyboardActions(onSearch = { onSubmit(); focus.clearFocus() }),
        textStyle = MaterialTheme.typography.bodyLarge.copy(fontSize = 17.sp),
        shape = RoundedCornerShape(16.dp),
        colors = OutlinedTextFieldDefaults.colors(
            focusedContainerColor = Color.White,
            unfocusedContainerColor = Color.White,
            focusedBorderColor = SifteColors.Field,
            unfocusedBorderColor = SifteColors.Line,
        ),
        modifier = Modifier.fillMaxWidth().padding(horizontal = 16.dp),
    )
}

/** Outlined button with an icon, a label and an optional green count bubble. */
@Composable
private fun ToolButton(text: String, icon: ImageVector, onClick: () -> Unit, modifier: Modifier = Modifier, count: Int = 0) {
    OutlinedButton(
        onClick = onClick,
        modifier = modifier.heightIn(min = 52.dp),
        shape = RoundedCornerShape(16.dp),
        border = BorderStroke(1.5.dp, if (count > 0) SifteColors.Field else SifteColors.Line),
        colors = ButtonDefaults.outlinedButtonColors(containerColor = Color.White, contentColor = SifteColors.Ink),
        contentPadding = PaddingValues(horizontal = 12.dp),
    ) {
        Icon(icon, contentDescription = null, modifier = Modifier.size(22.dp))
        Spacer(Modifier.width(8.dp))
        Text(text, fontSize = 16.sp, fontWeight = FontWeight.Bold, maxLines = 1, overflow = TextOverflow.Ellipsis)
        if (count > 0) {
            Spacer(Modifier.width(8.dp))
            Box(Modifier.size(24.dp).background(SifteColors.Field, CircleShape), contentAlignment = Alignment.Center) {
                Text("$count", color = Color.White, fontSize = 13.sp, fontWeight = FontWeight.ExtraBold)
            }
        }
    }
}

@Composable
private fun MarketTileView(tile: MarketTile, selected: Boolean, onClick: () -> Unit) {
    Surface(
        onClick = onClick,
        shape = RoundedCornerShape(18.dp),
        color = if (selected) SifteColors.FieldSoft else Color.White,
        border = BorderStroke(1.5.dp, if (selected) SifteColors.Field else SifteColors.Line),
        modifier = Modifier.width(100.dp).heightIn(min = 96.dp),
    ) {
        Column(
            Modifier.padding(horizontal = 6.dp, vertical = 12.dp),
            horizontalAlignment = Alignment.CenterHorizontally,
            verticalArrangement = Arrangement.spacedBy(6.dp),
        ) {
            Icon(tileIcon(tile), contentDescription = null, tint = SifteColors.Field, modifier = Modifier.size(32.dp))
            Text(
                stringResource(tileLabel(tile)),
                fontSize = 15.sp, fontWeight = FontWeight.Bold, textAlign = TextAlign.Center, lineHeight = 18.sp,
                color = if (selected) SifteColors.FieldDark else SifteColors.Ink, maxLines = 2,
            )
        }
    }
}

/**
 * One service per row: photo, title, price basis, area served and a big "Zəng et". Search cards do not say whether the
 * seller has a number, so [onCall] is null where accounts have none; the button then opens the listing to write there.
 */
@Composable
private fun ServiceCard(item: ListingCard, districtName: String?, calling: Boolean, onOpen: () -> Unit, onCall: (() -> Unit)?) {
    val shape = RoundedCornerShape(18.dp)
    Column(
        Modifier.fillMaxWidth().clip(shape).background(Color.White).border(1.dp, SifteColors.Line, shape).clickable(onClick = onOpen).padding(12.dp),
        verticalArrangement = Arrangement.spacedBy(12.dp),
    ) {
        Row(horizontalArrangement = Arrangement.spacedBy(12.dp)) {
            AsyncImage(
                model = item.photoUrl,
                contentDescription = null,
                placeholder = painterResource(placeholderFor(item.category)),
                error = painterResource(placeholderFor(item.category)),
                fallback = painterResource(placeholderFor(item.category)),
                contentScale = ContentScale.Crop,
                modifier = Modifier.size(96.dp).clip(RoundedCornerShape(14.dp)).background(SifteColors.Line),
            )
            Column(Modifier.weight(1f), verticalArrangement = Arrangement.spacedBy(4.dp)) {
                Text(item.title, style = MaterialTheme.typography.titleMedium, fontSize = 17.sp, maxLines = 2, overflow = TextOverflow.Ellipsis)
                Text(
                    servicePriceLabel(item, item.unit?.let { unitLabel(it) }) ?: stringResource(R.string.listings_negotiable),
                    color = SifteColors.Field, fontSize = 17.sp, fontWeight = FontWeight.ExtraBold,
                )
                val place = listOfNotNull(item.village?.takeIf { it.isNotBlank() }, districtName).joinToString(", ")
                if (place.isNotEmpty()) {
                    Row(verticalAlignment = Alignment.CenterVertically) {
                        Icon(Icons.Outlined.Place, contentDescription = null, tint = SifteColors.Muted, modifier = Modifier.size(18.dp))
                        Spacer(Modifier.width(4.dp))
                        Text(place, color = SifteColors.Muted, fontSize = 16.sp, maxLines = 2, overflow = TextOverflow.Ellipsis)
                    }
                }
            }
        }
        if (onCall != null) PrimaryButton(text = stringResource(R.string.listings_call), onClick = onCall, loading = calling, icon = Icons.Outlined.Phone)
        else PrimaryButton(text = stringResource(R.string.listings_details), onClick = onOpen)
    }
}

@Composable
private fun ListFooter(state: BrowseUiState, onRetry: () -> Unit) {
    Box(Modifier.fillMaxWidth().heightIn(min = 64.dp), contentAlignment = Alignment.Center) {
        when {
            state.loadingMore -> CircularProgressIndicator(color = SifteColors.Field, modifier = Modifier.size(28.dp))
            state.loadMoreFailed -> TextButton(onClick = onRetry, modifier = Modifier.heightIn(min = 48.dp)) {
                Text(stringResource(R.string.listings_load_more_retry), color = SifteColors.Field, fontSize = 16.sp, fontWeight = FontWeight.Bold)
            }
            state.list.endReached && state.list.items.size > PAGE_SIZE -> Text(
                stringResource(R.string.listings_end), color = SifteColors.Muted, style = MaterialTheme.typography.bodyLarge,
            )
        }
    }
}

@Composable
private fun SaveSearchDialog(initial: String, onSave: (String) -> Unit, onDismiss: () -> Unit) {
    var label by rememberSaveable { mutableStateOf(initial) }
    AlertDialog(
        onDismissRequest = onDismiss,
        containerColor = Color.White,
        title = { Text(stringResource(R.string.listings_save_search)) },
        text = {
            Column(verticalArrangement = Arrangement.spacedBy(12.dp)) {
                Text(stringResource(R.string.listings_save_explain), style = MaterialTheme.typography.bodyLarge, color = SifteColors.Ink2)
                OutlinedTextField(
                    value = label,
                    onValueChange = { label = it.take(60) },
                    label = { Text(stringResource(R.string.listings_save_name)) },
                    singleLine = true,
                    textStyle = MaterialTheme.typography.bodyLarge.copy(fontSize = 17.sp),
                    shape = RoundedCornerShape(14.dp),
                    colors = OutlinedTextFieldDefaults.colors(focusedBorderColor = SifteColors.Field, unfocusedBorderColor = SifteColors.Line, focusedLabelColor = SifteColors.Field),
                    modifier = Modifier.fillMaxWidth(),
                )
            }
        },
        confirmButton = {
            TextButton(onClick = { onSave(label) }, enabled = label.isNotBlank(), modifier = Modifier.heightIn(min = 48.dp)) {
                Text(stringResource(R.string.listings_save), color = if (label.isNotBlank()) SifteColors.Field else SifteColors.Muted, fontWeight = FontWeight.Bold, fontSize = 16.sp)
            }
        },
        dismissButton = {
            TextButton(onClick = onDismiss, modifier = Modifier.heightIn(min = 48.dp)) {
                Text(stringResource(R.string.listings_cancel), color = SifteColors.Ink2, fontSize = 16.sp)
            }
        },
    )
}

/** "Torpaq · Quba · 1000–5000 ₼" — a name the user can keep or change. */
@Composable
private fun defaultLabel(state: BrowseUiState): String {
    val f = state.filters
    val russian = isRussian()
    val parts = listOfNotNull(
        stringResource(categoryLabel(f.category)),
        f.tile?.let { stringResource(tileLabel(it)) } ?: f.typeId?.let { id -> state.types.firstOrNull { it.id == id }?.name(russian) },
        state.districtName(f.districtId),
        rangeText(f.priceMin, f.priceMax)?.let { "$it ₼" },
        f.q.trim().takeIf { it.isNotEmpty() },
    )
    return parts.joinToString(" · ").take(60)
}

internal fun titleFor(tab: BrowseTab): Int = when (tab) {
    BrowseTab.LandMachinery -> R.string.listings_title_land_machinery
    BrowseTab.Market -> R.string.listings_title_market
    BrowseTab.Services -> R.string.listings_title_services
}

internal fun categoryLabel(c: Category): Int = when (c) {
    Category.Land -> R.string.listings_land
    Category.Machinery -> R.string.listings_machinery
    Category.Market -> R.string.listings_title_market
    Category.Service -> R.string.listings_title_services
}

private fun tileLabel(t: MarketTile): Int = when (t) {
    MarketTile.Fruit -> R.string.listings_tile_fruit
    MarketTile.Vegetable -> R.string.listings_tile_vegetable
    MarketTile.Grain -> R.string.listings_tile_grain
    MarketTile.Animal -> R.string.listings_tile_animal
    MarketTile.Poultry -> R.string.listings_tile_poultry
    MarketTile.Honey -> R.string.listings_tile_honey
    MarketTile.Dairy -> R.string.listings_tile_dairy
    MarketTile.Feed -> R.string.listings_tile_feed
}

private fun tileIcon(t: MarketTile): ImageVector = when (t) {
    MarketTile.Fruit -> Icons.Outlined.Park
    MarketTile.Vegetable -> Icons.Outlined.Eco
    MarketTile.Grain -> Icons.Outlined.Grain
    MarketTile.Animal -> Icons.Outlined.Pets
    MarketTile.Poultry -> Icons.Outlined.Egg
    MarketTile.Honey -> Icons.Outlined.EmojiNature
    MarketTile.Dairy -> Icons.Outlined.LocalDrink
    MarketTile.Feed -> Icons.Outlined.Grass
}

/** Whether the app is shown in Russian (type names come in both languages). */
@Composable
internal fun isRussian(): Boolean = LocalResources.current.configuration.locales[0].language == "ru"
