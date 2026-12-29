package az.sifte.feature.listings

import az.sifte.core.ui.appLanguage
import az.sifte.core.ui.nowMillis
import androidx.lifecycle.ViewModel
import androidx.lifecycle.viewModelScope
import az.sifte.core.model.Category
import az.sifte.core.model.ListingCard
import az.sifte.core.model.SearchPage
import az.sifte.core.network.ApiException
import az.sifte.core.network.SifteApi
import kotlinx.coroutines.Deferred
import kotlinx.coroutines.Job
import kotlinx.coroutines.async
import kotlinx.coroutines.delay
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.flow.asStateFlow
import kotlinx.coroutines.flow.update
import kotlinx.coroutines.launch
import kotlinx.coroutines.withTimeoutOrNull

/** What the area under the search field shows. */
enum class SearchMode {
    /** Empty field: recent searches and category tiles. */
    Start,

    /** Typing: suggestion rows. */
    Typing,

    /** A submitted search: the results grid. */
    Results,
}

data class SearchUiState(
    val input: String = "",
    val mode: SearchMode = SearchMode.Start,
    val recent: List<String> = emptyList(),
    val suggestions: List<SuggestionRow> = emptyList(),
    /** What the user submitted. */
    val submitted: String = "",
    /** What the results are actually for: [submitted], or the corrected word when it was replaced. */
    val searched: String = "",
    val didYouMean: DidYouMeanLine = DidYouMeanLine.None,
    /** The user asked for the original word after a replaced search. */
    val forcedOriginal: Boolean = false,
    /** Null = Hamısı. */
    val category: Category? = null,
    /** Extra filters of the chosen category (the browse filter sheet); null for Hamısı. */
    val filters: BrowseFilters? = null,
    val list: PagedList = PagedList(),
    val status: LoadStatus = LoadStatus.Ready,
    val error: ListingsError? = null,
    val loadingMore: Boolean = false,
    val loadMoreFailed: Boolean = false,
    val districts: List<District> = emptyList(),
    /** Pull to refresh on the results is running. */
    val refreshing: Boolean = false,
    /** When the results were last loaded (epoch millis; 0 = never), for the 2-minute rule. */
    val loadedAt: Long = 0L,
) {
    val isEmpty: Boolean get() = mode == SearchMode.Results && status == LoadStatus.Ready && list.items.isEmpty()
}

/** The search screen across every category: recent searches, suggestions while typing and results. */
class SearchViewModel(
    initialQuery: String,
    private val search: SifteApi,
    private val api: ListingsApi,
    private val recentStore: RecentSearches,
    private val launcher: BrowseLauncher,
) : ViewModel() {

    private val _state = MutableStateFlow(SearchUiState())
    val state: StateFlow<SearchUiState> = _state.asStateFlow()

    private var suggestJob: Job? = null
    private var loadJob: Job? = null
    private var refreshJob: Job? = null
    private var districtsJob: Job? = null
    /** District names come translated from the server. */
    private var districtsLang: String? = null
    /** Set after the suggest endpoint answered 404 (not deployed yet): stop asking for this screen. */
    private var suggestMissing = false
    private val suggestCache = LinkedHashMap<String, SuggestResponse>()

    init {
        viewModelScope.launch { recentStore.items.collect { list -> _state.update { it.copy(recent = list) } } }
        normalizeQuery(initialQuery).takeIf { it.isNotEmpty() }?.let { submit(it) }
    }

    fun onInputChange(text: String) {
        val input = text.take(100)
        _state.update { it.copy(input = input, mode = if (input.isBlank()) SearchMode.Start else SearchMode.Typing) }
        suggestJob?.cancel()
        val q = normalizeQuery(input)
        if (q.isEmpty()) {
            _state.update { it.copy(suggestions = emptyList()) }
            return
        }
        // Matching recent searches appear at once; the rest after a short pause.
        _state.update { it.copy(suggestions = mergeSuggestions(matchingRecent(it.recent, q), keepRemote(it.suggestions, q))) }
        if (q.length < SUGGEST_MIN_CHARS) return
        suggestJob = viewModelScope.launch {
            delay(SUGGEST_DEBOUNCE_MS)
            val remote = remoteSuggestions(q)
            _state.update { s ->
                if (normalizeQuery(s.input) != q) s
                else s.copy(suggestions = mergeSuggestions(matchingRecent(s.recent, q), remote))
            }
        }
    }

    /** Clear (x): back to recent searches and tiles. */
    fun clearInput() {
        suggestJob?.cancel()
        _state.update { it.copy(input = "", mode = SearchMode.Start, suggestions = emptyList()) }
    }

    /** Keyboard "search", a recent search, or "did you mean". */
    fun submit(text: String = _state.value.input) {
        val q = normalizeQuery(text)
        if (q.isEmpty()) return
        suggestJob?.cancel()
        _state.update { it.copy(input = q, submitted = q, mode = SearchMode.Results, suggestions = emptyList()) }
        viewModelScope.launch { recentStore.add(q) }
        runSearch(q, forcedOriginal = false)
    }

    /** A suggestion row: a type suggestion also picks its category and type. */
    fun pickSuggestion(row: SuggestionRow) {
        val category = categoryOf(row.category)
        if (category != null && row.kind == SuggestionKind.Type) {
            _state.update { it.copy(category = category, filters = BrowseFilters(category, typeId = row.typeId)) }
        }
        submit(row.text)
    }

    /** "Search the original word" after a replaced search. */
    fun searchOriginal() {
        val original = (_state.value.didYouMean as? DidYouMeanLine.Replaced)?.original ?: return
        runSearch(original, forcedOriginal = true)
    }

    /** Re-shows the results (e.g. after the field was focused and the user went back). */
    fun showResults() {
        if (_state.value.submitted.isEmpty()) return
        suggestJob?.cancel()
        _state.update { it.copy(input = it.submitted, mode = SearchMode.Results, suggestions = emptyList()) }
    }

    fun setCategory(category: Category?) {
        val s = _state.value
        if (s.category == category) return
        _state.update { it.copy(category = category, filters = category?.let { c -> BrowseFilters(c) }) }
        if (s.mode == SearchMode.Results) rerun()
    }

    fun applyFilters(filters: BrowseFilters) {
        _state.update { it.copy(category = filters.category, filters = filters.copy(q = "")) }
        rerun()
    }

    fun ensureDistricts() {
        val lang = appLanguage()
        if ((_state.value.districts.isNotEmpty() && districtsLang == lang) || districtsJob?.isActive == true) return
        districtsJob = viewModelScope.launch {
            attempt { api.districts(lang) }.onSuccess { list -> districtsLang = lang; _state.update { it.copy(districts = list) } }
        }
    }

    /** A category tile: Torpaq and Texnika share a tab, so the tab is told which one to show. Returns the tab to open. */
    fun openCategory(category: Category): BrowseTab {
        if (category == Category.Land || category == Category.Machinery) launcher.open(BrowseFilters(category))
        return tabFor(category)
    }

    fun removeRecent(query: String) {
        viewModelScope.launch { recentStore.remove(query) }
    }

    fun clearRecent() {
        viewModelScope.launch { recentStore.clear() }
    }

    fun retry() = rerun()

    /** Pull to refresh on the results: page 1 of the same words again, the old cards stay meanwhile. */
    fun refresh() = refreshResults(quiet = false)

    /** In the background when the results are older than 2 minutes; failures are ignored. */
    fun refreshQuietly() = refreshResults(quiet = true)

    private fun refreshResults(quiet: Boolean) {
        val s = _state.value
        if (s.mode != SearchMode.Results || s.submitted.isEmpty() || s.status == LoadStatus.Loading || s.refreshing) return
        if (refreshJob?.isActive == true) return
        if (s.status == LoadStatus.Error || s.list.items.isEmpty()) {
            if (!quiet) rerun()
            return
        }
        // Pull to refresh starts over from page 1 (the user is at the top). A quiet refresh fetches the
        // pages already shown again, so the grid does not shrink under the user; not when this deep.
        val pages = if (quiet) s.list.page.coerceAtLeast(1) else 1
        if (pages > QUIET_MAX_PAGES) return
        val q = s.searched
        loadJob?.cancel()
        _state.update { it.copy(refreshing = !quiet, loadingMore = false) }
        val job = viewModelScope.launch {
            var list = PagedList()
            for (page in 1..pages) {
                val result = attempt { fetch(q, page) }.getOrNull()
                if (result == null) {
                    _state.update { it.copy(refreshing = false) }
                    return@launch
                }
                list = list.append(result)
                if (list.endReached) break
            }
            _state.update {
                if (it.searched != q || it.status != LoadStatus.Ready) it.copy(refreshing = false)
                else it.copy(list = list, refreshing = false, loadMoreFailed = false, loadedAt = nowMillis())
            }
        }
        refreshJob = job
        loadJob = job
    }

    fun loadMore() {
        val s = _state.value
        if (s.mode != SearchMode.Results || s.status != LoadStatus.Ready || s.loadingMore || s.list.endReached) return
        if (refreshJob?.isActive == true) return
        val page = s.list.nextPage
        val q = s.searched
        _state.update { it.copy(loadingMore = true, loadMoreFailed = false) }
        loadJob = viewModelScope.launch {
            attempt { fetch(q, page) }
                .onSuccess { result -> _state.update { it.copy(list = it.list.append(result), loadingMore = false) } }
                .onFailure { _state.update { it.copy(loadingMore = false, loadMoreFailed = true) } }
        }
    }

    private fun rerun() {
        val s = _state.value
        if (s.submitted.isEmpty()) return
        // Keep the user's choice of the original word when they already asked for it.
        runSearch(s.submitted, forcedOriginal = s.forcedOriginal)
    }

    private fun runSearch(q: String, forcedOriginal: Boolean) {
        loadJob?.cancel()
        _state.update {
            it.copy(
                refreshing = false,
                searched = q, forcedOriginal = forcedOriginal, status = LoadStatus.Loading, list = PagedList(), error = null,
                didYouMean = DidYouMeanLine.None, loadingMore = false, loadMoreFailed = false,
            )
        }
        loadJob = viewModelScope.launch {
            val hint: Deferred<String?> = async { suggestResponse(q)?.didYouMean }
            attempt { fetch(q, 1) }
                .onSuccess { first ->
                    var shown = first
                    var searched = q
                    // A slow or missing suggest endpoint must not hold back the results.
                    var line = didYouMeanLine(q, withTimeoutOrNull(HINT_WAIT_MS) { hint.await() }, first.total, forcedOriginal)
                    hint.cancel()
                    val replaced = line as? DidYouMeanLine.Replaced
                    if (replaced != null) {
                        val corrected = attempt { fetch(replaced.corrected, 1) }.getOrNull()
                        if (corrected != null && corrected.items.isNotEmpty()) {
                            shown = corrected
                            searched = replaced.corrected
                        } else {
                            line = DidYouMeanLine.None
                        }
                    }
                    _state.update {
                        it.copy(
                            list = PagedList().append(shown), searched = searched, didYouMean = line, status = LoadStatus.Ready,
                            loadedAt = nowMillis(),
                        )
                    }
                }
                .onFailure { e ->
                    hint.cancel()
                    _state.update { it.copy(status = LoadStatus.Error, error = listingsErrorOf(e)) }
                }
        }
    }

    private suspend fun fetch(q: String, page: Int): SearchPage<ListingCard> {
        val s = _state.value
        val params = s.filters?.copy(q = q)?.searchParams() ?: mapOf("q" to q, "sort" to BrowseSort.Newest.api)
        // smart=1: the server understands "Şəkidə 10 sot torpaq 20 minə qədər" and fixes typos.
        return search.search(s.category, page, PAGE_SIZE, params + ("smart" to "1"))
    }

    /** Server suggestions, or (endpoint missing / any error) listing titles from the normal search. */
    private suspend fun remoteSuggestions(q: String): List<SuggestionRow> {
        suggestResponse(q)?.let { response ->
            return response.suggestions.map { SuggestionRow(it.text.trim(), SuggestionKind.of(it.kind), it.category, it.typeId) }
        }
        return attempt { search.search(null, 1, 5, mapOf("q" to q)) }.getOrNull()
            ?.items.orEmpty()
            .map { SuggestionRow(it.title.trim(), SuggestionKind.Listing, it.category.api) }
    }

    /** Cached per query; null when the endpoint is missing or failed. */
    private suspend fun suggestResponse(q: String): SuggestResponse? {
        val key = q.lowercase()
        suggestCache[key]?.let { return it }
        if (suggestMissing) return null
        return attempt { api.suggest(q, appLanguage()) }
            .onSuccess { r ->
                suggestCache[key] = r
                if (suggestCache.size > 30) suggestCache.remove(suggestCache.keys.first())
            }
            .onFailure { e -> if (e is ApiException && (e.status == 404 || e.status == 405)) suggestMissing = true }
            .getOrNull()
    }

    /** Server rows that still contain the typed text, kept on screen until fresh ones arrive. */
    private fun keepRemote(rows: List<SuggestionRow>, q: String) =
        rows.filter { it.kind != SuggestionKind.Recent && highlightRange(it.text, q) != null }
}

/** How long the results wait for the "did you mean" hint before showing without it. */
private const val HINT_WAIT_MS = 1500L
