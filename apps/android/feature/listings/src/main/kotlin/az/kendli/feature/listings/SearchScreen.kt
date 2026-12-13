package az.kendli.feature.listings

import android.app.Activity
import android.content.ActivityNotFoundException
import android.content.Intent
import android.speech.RecognizerIntent
import androidx.activity.compose.BackHandler
import androidx.activity.compose.rememberLauncherForActivityResult
import androidx.activity.result.contract.ActivityResultContracts
import androidx.compose.foundation.BorderStroke
import androidx.compose.foundation.background
import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.PaddingValues
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.heightIn
import androidx.compose.foundation.layout.imePadding
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.statusBarsPadding
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.grid.GridCells
import androidx.compose.foundation.lazy.grid.GridItemSpan
import androidx.compose.foundation.lazy.grid.LazyGridScope
import androidx.compose.foundation.lazy.grid.LazyVerticalGrid
import androidx.compose.foundation.lazy.grid.items
import androidx.compose.foundation.lazy.grid.rememberLazyGridState
import androidx.compose.foundation.lazy.items
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.text.KeyboardActions
import androidx.compose.foundation.text.KeyboardOptions
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.automirrored.outlined.ArrowBack
import androidx.compose.material.icons.automirrored.outlined.TrendingUp
import androidx.compose.material.icons.outlined.Agriculture
import androidx.compose.material.icons.outlined.Category
import androidx.compose.material.icons.outlined.Close
import androidx.compose.material.icons.outlined.CloudOff
import androidx.compose.material.icons.outlined.Handyman
import androidx.compose.material.icons.outlined.History
import androidx.compose.material.icons.outlined.Landscape
import androidx.compose.material.icons.outlined.Mic
import androidx.compose.material.icons.outlined.Search
import androidx.compose.material.icons.outlined.SearchOff
import androidx.compose.material.icons.outlined.ShoppingBasket
import androidx.compose.material.icons.outlined.Tune
import androidx.compose.material3.ButtonDefaults
import androidx.compose.material3.CircularProgressIndicator
import androidx.compose.material3.Icon
import androidx.compose.material3.IconButton
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.OutlinedButton
import androidx.compose.material3.OutlinedTextField
import androidx.compose.material3.OutlinedTextFieldDefaults
import androidx.compose.material3.Surface
import androidx.compose.material3.Text
import androidx.compose.material3.TextButton
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.runtime.setValue
import androidx.compose.runtime.snapshotFlow
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.focus.FocusRequester
import androidx.compose.ui.focus.focusRequester
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.vector.ImageVector
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.platform.LocalFocusManager
import androidx.compose.ui.platform.LocalSoftwareKeyboardController
import androidx.compose.ui.res.pluralStringResource
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.semantics.LiveRegionMode
import androidx.compose.ui.semantics.Role
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.semantics.liveRegion
import androidx.compose.ui.semantics.paneTitle
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.text.AnnotatedString
import androidx.compose.ui.text.SpanStyle
import androidx.compose.ui.text.buildAnnotatedString
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.input.ImeAction
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.text.withStyle
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import androidx.lifecycle.compose.collectAsStateWithLifecycle
import androidx.navigation.NavController
import az.kendli.core.designsystem.KendliColors
import az.kendli.core.model.Category
import az.kendli.core.navigation.LandMachineryRoute
import az.kendli.core.navigation.ListingRoute
import az.kendli.core.navigation.MarketRoute
import az.kendli.core.navigation.ServicesRoute
import az.kendli.core.ui.ChipRow
import az.kendli.core.ui.ListingCardView
import az.kendli.core.ui.MessageState
import org.koin.compose.viewmodel.koinViewModel
import org.koin.core.parameter.parametersOf

/** Search across every category, opened from the feed's search icon and "Hamısında axtar" in the browse tabs. */
@Composable
internal fun SearchScreen(initialQuery: String, nav: NavController) {
    val vm: SearchViewModel = koinViewModel(key = "search-$initialQuery", parameters = { parametersOf(initialQuery) })
    val state by vm.state.collectAsStateWithLifecycle()
    val focus = LocalFocusManager.current
    val keyboard = LocalSoftwareKeyboardController.current
    val focusRequester = remember { FocusRequester() }
    var showFilters by rememberSaveable { mutableStateOf(false) }

    // Opened empty: the keyboard comes up at once. Opened with words: the results are shown instead.
    LaunchedEffect(Unit) {
        if (initialQuery.isBlank()) {
            focusRequester.requestFocus()
            keyboard?.show()
        }
    }
    // Back while editing over earlier results returns to those results.
    BackHandler(enabled = state.mode != SearchMode.Results && state.submitted.isNotEmpty()) { vm.showResults() }

    RefreshWhenStale(state.loadedAt, vm::refreshQuietly)
    RefreshRequests(nav, onRequest = vm::refreshQuietly)

    val submit: (String) -> Unit = { text ->
        vm.submit(text)
        focus.clearFocus()
        keyboard?.hide()
    }

    Column(Modifier.fillMaxSize().background(KendliColors.Ground).statusBarsPadding()) {
        SearchBar(
            text = state.input,
            onChange = vm::onInputChange,
            onSubmit = { submit(state.input) },
            onClear = { vm.clearInput(); focusRequester.requestFocus(); keyboard?.show() },
            onVoice = submit,
            onBack = { nav.popBackStack() },
            focusRequester = focusRequester,
        )
        Box(Modifier.weight(1f).fillMaxWidth().imePadding()) {
            when (state.mode) {
                SearchMode.Start -> StartPanel(
                    recent = state.recent,
                    onRecent = submit,
                    onRemove = vm::removeRecent,
                    onClearAll = vm::clearRecent,
                    onCategory = { category ->
                        when (vm.openCategory(category)) {
                            BrowseTab.LandMachinery -> nav.openTab(LandMachineryRoute)
                            BrowseTab.Market -> nav.openTab(MarketRoute)
                            BrowseTab.Services -> nav.openTab(ServicesRoute)
                        }
                    },
                )
                SearchMode.Typing -> SuggestionList(
                    typed = state.input,
                    rows = state.suggestions,
                    onPick = { row -> vm.pickSuggestion(row); focus.clearFocus(); keyboard?.hide() },
                )
                SearchMode.Results -> ResultsGrid(
                    state = state,
                    vm = vm,
                    onOpen = { nav.navigate(ListingRoute(it)) },
                    onFilters = { vm.ensureDistricts(); showFilters = true },
                )
            }
        }
    }

    val filters = state.filters
    if (showFilters && filters != null) {
        FilterSheet(
            state = BrowseUiState(tab = tabFor(filters.category), filters = filters, districts = state.districts),
            onApply = { vm.applyFilters(it); showFilters = false },
            onDismiss = { showFilters = false },
        )
    }
}

/** Back arrow, big search field, voice and clear buttons. */
@Composable
private fun SearchBar(
    text: String,
    onChange: (String) -> Unit,
    onSubmit: () -> Unit,
    onClear: () -> Unit,
    onVoice: (String) -> Unit,
    onBack: () -> Unit,
    focusRequester: FocusRequester,
) {
    val context = LocalContext.current
    val speechIntent = remember { Intent(RecognizerIntent.ACTION_RECOGNIZE_SPEECH) }
    val canListen = remember { speechIntent.resolveActivity(context.packageManager) != null }
    val language = if (isRussian()) "ru-RU" else "az-AZ"
    val prompt = stringResource(R.string.listings_search_voice_prompt)
    val voice = rememberLauncherForActivityResult(ActivityResultContracts.StartActivityForResult()) { result ->
        val spoken = result.data?.getStringArrayListExtra(RecognizerIntent.EXTRA_RESULTS)?.firstOrNull()
        if (result.resultCode == Activity.RESULT_OK && !spoken.isNullOrBlank()) onVoice(spoken)
    }

    Row(
        Modifier.fillMaxWidth().padding(start = 4.dp, end = 12.dp, top = 8.dp, bottom = 8.dp),
        verticalAlignment = Alignment.CenterVertically,
    ) {
        IconButton(onClick = onBack, modifier = Modifier.size(52.dp)) {
            Icon(Icons.AutoMirrored.Outlined.ArrowBack, contentDescription = stringResource(R.string.listings_back), tint = KendliColors.Ink, modifier = Modifier.size(28.dp))
        }
        OutlinedTextField(
            value = text,
            onValueChange = onChange,
            placeholder = { Text(stringResource(R.string.listings_search_all_hint), fontSize = 18.sp, maxLines = 1, overflow = TextOverflow.Ellipsis) },
            leadingIcon = { Icon(Icons.Outlined.Search, contentDescription = null, modifier = Modifier.size(26.dp)) },
            trailingIcon = {
                Row(verticalAlignment = Alignment.CenterVertically) {
                    if (text.isNotEmpty()) {
                        IconButton(onClick = onClear, modifier = Modifier.size(48.dp)) {
                            Icon(Icons.Outlined.Close, contentDescription = stringResource(R.string.listings_search_clear))
                        }
                    }
                    if (canListen) {
                        IconButton(
                            onClick = {
                                val intent = Intent(speechIntent)
                                    .putExtra(RecognizerIntent.EXTRA_LANGUAGE_MODEL, RecognizerIntent.LANGUAGE_MODEL_FREE_FORM)
                                    .putExtra(RecognizerIntent.EXTRA_LANGUAGE, language)
                                    .putExtra(RecognizerIntent.EXTRA_LANGUAGE_PREFERENCE, language)
                                    .putExtra(RecognizerIntent.EXTRA_PROMPT, prompt)
                                    .putExtra(RecognizerIntent.EXTRA_MAX_RESULTS, 1)
                                try {
                                    voice.launch(intent)
                                } catch (_: ActivityNotFoundException) {
                                    // The recognizer went away since the check; nothing to do.
                                }
                            },
                            modifier = Modifier.size(48.dp),
                        ) {
                            Icon(Icons.Outlined.Mic, contentDescription = stringResource(R.string.listings_search_voice), tint = KendliColors.Field, modifier = Modifier.size(26.dp))
                        }
                    }
                }
            },
            singleLine = true,
            keyboardOptions = KeyboardOptions(imeAction = ImeAction.Search),
            keyboardActions = KeyboardActions(onSearch = { onSubmit() }),
            textStyle = MaterialTheme.typography.bodyLarge.copy(fontSize = 19.sp),
            shape = RoundedCornerShape(18.dp),
            colors = OutlinedTextFieldDefaults.colors(
                focusedContainerColor = Color.White,
                unfocusedContainerColor = Color.White,
                focusedBorderColor = KendliColors.Field,
                unfocusedBorderColor = KendliColors.Line,
            ),
            modifier = Modifier.weight(1f).heightIn(min = 60.dp).focusRequester(focusRequester),
        )
    }
}

/** Empty field: recent searches (each removable) and the four category tiles. */
@Composable
private fun StartPanel(
    recent: List<String>,
    onRecent: (String) -> Unit,
    onRemove: (String) -> Unit,
    onClearAll: () -> Unit,
    onCategory: (Category) -> Unit,
) {
    LazyColumn(Modifier.fillMaxSize(), contentPadding = PaddingValues(bottom = 24.dp)) {
        if (recent.isNotEmpty()) {
            item(key = "recent-header") {
                Row(Modifier.fillMaxWidth().padding(start = 20.dp, end = 8.dp, top = 8.dp), verticalAlignment = Alignment.CenterVertically) {
                    SectionTitle(stringResource(R.string.listings_search_recent), Modifier.weight(1f))
                    TextButton(onClick = onClearAll, modifier = Modifier.heightIn(min = 48.dp)) {
                        Text(stringResource(R.string.listings_search_recent_clear), color = KendliColors.Field, fontSize = 16.sp, fontWeight = FontWeight.Bold)
                    }
                }
            }
            items(recent, key = { "recent-$it" }) { query ->
                Row(
                    Modifier.fillMaxWidth().clickable { onRecent(query) }.heightIn(min = 56.dp).padding(start = 20.dp, end = 8.dp),
                    verticalAlignment = Alignment.CenterVertically,
                ) {
                    Icon(Icons.Outlined.History, contentDescription = null, tint = KendliColors.Muted, modifier = Modifier.size(24.dp))
                    Spacer(Modifier.width(14.dp))
                    Text(query, fontSize = 18.sp, color = KendliColors.Ink, maxLines = 1, overflow = TextOverflow.Ellipsis, modifier = Modifier.weight(1f))
                    IconButton(onClick = { onRemove(query) }, modifier = Modifier.size(48.dp)) {
                        Icon(Icons.Outlined.Close, contentDescription = stringResource(R.string.listings_search_recent_remove, query), tint = KendliColors.Muted)
                    }
                }
            }
        }
        item(key = "categories") {
            Column(Modifier.padding(horizontal = 16.dp, vertical = 12.dp), verticalArrangement = Arrangement.spacedBy(12.dp)) {
                SectionTitle(stringResource(R.string.listings_search_categories), Modifier.padding(start = 4.dp))
                SEARCH_CATEGORIES.chunked(2).forEach { pair ->
                    Row(horizontalArrangement = Arrangement.spacedBy(12.dp)) {
                        pair.forEach { category ->
                            CategoryTile(category, onClick = { onCategory(category) }, modifier = Modifier.weight(1f))
                        }
                    }
                }
            }
        }
    }
}

private val SEARCH_CATEGORIES = listOf(Category.Land, Category.Machinery, Category.Market, Category.Service)

@Composable
private fun SectionTitle(text: String, modifier: Modifier = Modifier) {
    Text(text, fontSize = 19.sp, fontWeight = FontWeight.ExtraBold, color = KendliColors.Ink, modifier = modifier)
}

@Composable
private fun CategoryTile(category: Category, onClick: () -> Unit, modifier: Modifier = Modifier) {
    Surface(
        onClick = onClick,
        shape = RoundedCornerShape(20.dp),
        color = Color.White,
        border = BorderStroke(1.5.dp, KendliColors.Line),
        modifier = modifier.heightIn(min = 110.dp),
    ) {
        Column(
            Modifier.padding(14.dp),
            horizontalAlignment = Alignment.CenterHorizontally,
            verticalArrangement = Arrangement.spacedBy(8.dp, Alignment.CenterVertically),
        ) {
            Box(Modifier.size(52.dp).background(KendliColors.FieldSoft, RoundedCornerShape(16.dp)), contentAlignment = Alignment.Center) {
                Icon(categoryIcon(category), contentDescription = null, tint = KendliColors.FieldDark, modifier = Modifier.size(32.dp))
            }
            Text(stringResource(searchCategoryLabel(category)), fontSize = 18.sp, fontWeight = FontWeight.Bold, color = KendliColors.Ink, maxLines = 1)
        }
    }
}

/** Suggestions while typing: an icon per kind and the typed part in bold. */
@Composable
private fun SuggestionList(typed: String, rows: List<SuggestionRow>, onPick: (SuggestionRow) -> Unit) {
    // TalkBack hears how many suggestions appeared (the list under the field acts as a combobox popup).
    val announced = pluralStringResource(R.plurals.listings_search_suggestions_count, rows.size, rows.size)
    LazyColumn(
        Modifier.fillMaxSize().semantics { paneTitle = announced },
        contentPadding = PaddingValues(vertical = 4.dp),
    ) {
        items(rows, key = { "${it.kind}-${it.text}-${it.typeId}" }) { row ->
            val kindLabel = stringResource(kindLabel(row.kind))
            Row(
                Modifier.fillMaxWidth()
                    .clickable(role = Role.Button) { onPick(row) }
                    .heightIn(min = 56.dp)
                    .padding(horizontal = 20.dp, vertical = 8.dp)
                    .semantics { contentDescription = "${row.text}, $kindLabel" },
                verticalAlignment = Alignment.CenterVertically,
            ) {
                Icon(kindIcon(row.kind), contentDescription = null, tint = KendliColors.Muted, modifier = Modifier.size(24.dp))
                Spacer(Modifier.width(14.dp))
                Text(highlighted(row.text, typed), fontSize = 18.sp, color = KendliColors.Ink, maxLines = 2, overflow = TextOverflow.Ellipsis)
            }
        }
    }
}

/** [text] with the part that matches [typed] in bold. */
private fun highlighted(text: String, typed: String): AnnotatedString {
    val range = highlightRange(text, typed) ?: return AnnotatedString(text)
    return buildAnnotatedString {
        append(text.substring(0, range.first))
        withStyle(SpanStyle(fontWeight = FontWeight.ExtraBold)) { append(text.substring(range.first, range.last + 1)) }
        append(text.substring(range.last + 1))
    }
}

/** Results: category chips, filter button, count, "did you mean" line, the 2-column grid and pagination. */
@Composable
private fun ResultsGrid(state: SearchUiState, vm: SearchViewModel, onOpen: (String) -> Unit, onFilters: () -> Unit) {
    val gridState = rememberLazyGridState()
    LaunchedEffect(gridState) {
        snapshotFlow { gridState.layoutInfo.let { (it.visibleItemsInfo.lastOrNull()?.index ?: 0) to it.totalItemsCount } }
            .collect { (last, total) -> if (total > 0 && last >= total - 4) vm.loadMore() }
    }
    LaunchedEffect(state.searched, state.category, state.filters) { if (gridState.firstVisibleItemIndex > 0) gridState.scrollToItem(0) }

    KendliPullToRefresh(isRefreshing = state.refreshing, onRefresh = vm::refresh, modifier = Modifier.fillMaxSize()) {
        LazyVerticalGrid(
            columns = GridCells.Fixed(2),
            state = gridState,
            contentPadding = PaddingValues(start = 12.dp, end = 12.dp, top = 0.dp, bottom = 32.dp),
            horizontalArrangement = Arrangement.spacedBy(10.dp),
            verticalArrangement = Arrangement.spacedBy(10.dp),
            modifier = Modifier.fillMaxSize(),
        ) {
            fullSpan("chips") {
                Column(verticalArrangement = Arrangement.spacedBy(8.dp)) {
                    ChipRow(
                        options = listOf<Pair<Category?, String>>(null to stringResource(R.string.listings_all)) +
                            SEARCH_CATEGORIES.map { it to stringResource(searchCategoryLabel(it)) },
                        selected = state.category,
                        onSelect = vm::setCategory,
                        contentPadding = PaddingValues(horizontal = 4.dp),
                    )
                    val filters = state.filters
                    if (filters != null) {
                        FilterButton(count = filters.activeCount, onClick = onFilters)
                    }
                }
            }
            when {
                state.status == LoadStatus.Loading -> fullSpan("loading") {
                    Box(Modifier.fillMaxWidth().heightIn(min = 320.dp), contentAlignment = Alignment.Center) {
                        CircularProgressIndicator(color = KendliColors.Field)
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
                else -> {
                    fullSpan("summary") {
                        Column(Modifier.padding(horizontal = 4.dp), verticalArrangement = Arrangement.spacedBy(2.dp)) {
                            DidYouMean(state.didYouMean, onOriginal = vm::searchOriginal, onCorrected = { vm.submit(it) })
                            if (state.list.items.isNotEmpty()) {
                                Text(
                                    pluralStringResource(R.plurals.listings_search_found, state.list.total, state.list.total),
                                    fontSize = 16.sp, color = KendliColors.Ink2, fontWeight = FontWeight.SemiBold,
                                    modifier = Modifier.semantics { liveRegion = LiveRegionMode.Polite },
                                )
                            }
                        }
                    }
                    if (state.isEmpty) {
                        fullSpan("empty") { EmptyResults(categoryChosen = state.category != null, onEverywhere = { vm.setCategory(null) }) }
                    } else {
                        items(state.list.items, key = { it.id }) { item -> ListingCardView(item, onClick = { onOpen(item.id) }) }
                        fullSpan("footer") { ResultsFooter(state, vm::loadMore) }
                    }
                }
            }
        }
    }
}

private fun LazyGridScope.fullSpan(key: String, content: @Composable () -> Unit) {
    item(key = key, span = { GridItemSpan(maxLineSpan) }) { content() }
}

@Composable
private fun FilterButton(count: Int, onClick: () -> Unit) {
    OutlinedButton(
        onClick = onClick,
        modifier = Modifier.padding(horizontal = 4.dp).heightIn(min = 48.dp),
        shape = RoundedCornerShape(16.dp),
        border = BorderStroke(1.5.dp, if (count > 0) KendliColors.Field else KendliColors.Line),
        colors = ButtonDefaults.outlinedButtonColors(containerColor = Color.White, contentColor = KendliColors.Ink),
    ) {
        Icon(Icons.Outlined.Tune, contentDescription = null, modifier = Modifier.size(22.dp))
        Spacer(Modifier.width(8.dp))
        Text(stringResource(R.string.listings_filter), fontSize = 16.sp, fontWeight = FontWeight.Bold)
        if (count > 0) {
            Spacer(Modifier.width(8.dp))
            Text("$count", color = KendliColors.Field, fontSize = 16.sp, fontWeight = FontWeight.ExtraBold)
        }
    }
}

@Composable
private fun DidYouMean(line: DidYouMeanLine, onOriginal: () -> Unit, onCorrected: (String) -> Unit) {
    when (line) {
        DidYouMeanLine.None -> Unit
        is DidYouMeanLine.Replaced -> Column {
            Text(
                stringResource(R.string.listings_search_replaced, line.original, line.corrected),
                fontSize = 17.sp, lineHeight = 23.sp, color = KendliColors.Ink,
            )
            TextButton(onClick = onOriginal, contentPadding = PaddingValues(horizontal = 0.dp), modifier = Modifier.heightIn(min = 48.dp)) {
                Text(stringResource(R.string.listings_search_original, line.original), color = KendliColors.Field, fontSize = 17.sp, fontWeight = FontWeight.Bold)
            }
        }
        is DidYouMeanLine.Suggest -> TextButton(
            onClick = { onCorrected(line.corrected) },
            contentPadding = PaddingValues(horizontal = 0.dp),
            modifier = Modifier.heightIn(min = 48.dp),
        ) {
            Text(stringResource(R.string.listings_search_did_you_mean, line.corrected), color = KendliColors.Field, fontSize = 17.sp, fontWeight = FontWeight.Bold)
        }
    }
}

/** "Heç nə tapılmadı" with simple tips, and "Hamısında axtar" when one category is chosen. */
@Composable
private fun EmptyResults(categoryChosen: Boolean, onEverywhere: () -> Unit) {
    Column(
        Modifier.fillMaxWidth().padding(horizontal = 16.dp, vertical = 32.dp),
        horizontalAlignment = Alignment.CenterHorizontally,
        verticalArrangement = Arrangement.spacedBy(10.dp),
    ) {
        Icon(Icons.Outlined.SearchOff, contentDescription = null, tint = KendliColors.Muted, modifier = Modifier.size(56.dp))
        Text(stringResource(R.string.listings_search_empty_title), fontSize = 22.sp, fontWeight = FontWeight.ExtraBold, color = KendliColors.Ink)
        Column(verticalArrangement = Arrangement.spacedBy(4.dp)) {
            Text(stringResource(R.string.listings_search_tips), fontSize = 17.sp, fontWeight = FontWeight.Bold, color = KendliColors.Ink2)
            Text("• " + stringResource(R.string.listings_search_tip_spelling), fontSize = 17.sp, color = KendliColors.Ink2)
            Text("• " + stringResource(R.string.listings_search_tip_shorter), fontSize = 17.sp, color = KendliColors.Ink2)
        }
        if (categoryChosen) {
            TextButton(onClick = onEverywhere, modifier = Modifier.heightIn(min = 48.dp)) {
                Text(stringResource(R.string.listings_search_everywhere), color = KendliColors.Field, fontSize = 17.sp, fontWeight = FontWeight.Bold)
            }
        }
    }
}

@Composable
private fun ResultsFooter(state: SearchUiState, onRetry: () -> Unit) {
    Box(Modifier.fillMaxWidth().heightIn(min = 64.dp), contentAlignment = Alignment.Center) {
        when {
            state.loadingMore -> CircularProgressIndicator(color = KendliColors.Field, modifier = Modifier.size(28.dp))
            state.loadMoreFailed -> TextButton(onClick = onRetry, modifier = Modifier.heightIn(min = 48.dp)) {
                Text(stringResource(R.string.listings_load_more_retry), color = KendliColors.Field, fontSize = 16.sp, fontWeight = FontWeight.Bold)
            }
            state.list.endReached && state.list.items.size > PAGE_SIZE -> Text(
                stringResource(R.string.listings_end), color = KendliColors.Muted, style = MaterialTheme.typography.bodyLarge,
            )
        }
    }
}

private fun searchCategoryLabel(c: Category): Int = when (c) {
    Category.Land -> R.string.listings_cat_land
    Category.Machinery -> R.string.listings_cat_machinery
    Category.Market -> R.string.listings_cat_market
    Category.Service -> R.string.listings_cat_service
}

private fun categoryIcon(c: Category): ImageVector = when (c) {
    Category.Land -> Icons.Outlined.Landscape
    Category.Machinery -> Icons.Outlined.Agriculture
    Category.Market -> Icons.Outlined.ShoppingBasket
    Category.Service -> Icons.Outlined.Handyman
}

private fun kindIcon(kind: SuggestionKind): ImageVector = when (kind) {
    SuggestionKind.Listing -> Icons.Outlined.Search
    SuggestionKind.Type -> Icons.Outlined.Category
    SuggestionKind.Popular -> Icons.AutoMirrored.Outlined.TrendingUp
    SuggestionKind.Recent -> Icons.Outlined.History
}

private fun kindLabel(kind: SuggestionKind): Int = when (kind) {
    SuggestionKind.Listing -> R.string.listings_search_kind_listing
    SuggestionKind.Type -> R.string.listings_search_kind_type
    SuggestionKind.Popular -> R.string.listings_search_kind_popular
    SuggestionKind.Recent -> R.string.listings_search_kind_recent
}
