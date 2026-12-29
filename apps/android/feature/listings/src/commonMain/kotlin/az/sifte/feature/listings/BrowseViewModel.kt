package az.sifte.feature.listings

import az.sifte.core.ui.appLanguage
import az.sifte.core.ui.nowMillis
import androidx.lifecycle.ViewModel
import androidx.lifecycle.viewModelScope
import az.sifte.core.model.Category
import az.sifte.core.network.SifteApi
import az.sifte.core.network.SessionManager
import kotlinx.coroutines.Job
import kotlinx.coroutines.delay
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.flow.asStateFlow
import kotlinx.coroutines.flow.update
import kotlinx.coroutines.launch
import kotlin.coroutines.cancellation.CancellationException

/** Runs [block], turning failures into a [Result] but letting coroutine cancellation through. */
internal suspend fun <T> attempt(block: suspend () -> T): Result<T> = try {
    Result.success(block())
} catch (e: CancellationException) {
    throw e
} catch (e: Exception) {
    Result.failure(e)
}

/** State of one browse tab: filters, the paged grid, districts and types for the filter sheet. */
class BrowseViewModel(
    private val tab: BrowseTab,
    private val search: SifteApi,
    private val api: ListingsApi,
    private val session: SessionManager,
    private val launcher: BrowseLauncher,
) : ViewModel() {

    private val _state = MutableStateFlow(BrowseUiState(tab = tab, filters = BrowseFilters(tab.defaultCategory)))
    val state: StateFlow<BrowseUiState> = _state.asStateFlow()

    private var loadJob: Job? = null
    private var queryJob: Job? = null
    private var typesJob: Job? = null
    private var districtsJob: Job? = null
    /** District names come translated from the server. */
    private var districtsLang: String? = null

    init {
        launcher.take(tab)?.let { saved -> _state.update { it.copy(filters = saved, queryText = saved.q) } }
        viewModelScope.launch { session.signedIn.collect { s -> _state.update { it.copy(signedIn = s == true) } } }
        loadDistricts()
        loadTypes(_state.value.filters.category)
        reload()
        // A saved search opened later, while this tab is already alive.
        viewModelScope.launch { launcher.pending.collect { if (it != null) launcher.take(tab)?.let(::openSaved) } }
    }

    fun refresh() = reload(refreshing = true)

    /**
     * Background refresh (the app came back after a while, or the user posted or changed a listing):
     * the pages already shown are fetched again and swapped in without a spinner; failures are ignored.
     */
    fun refreshQuietly() {
        val s = _state.value
        if (s.status != LoadStatus.Ready || s.loadingMore || s.list.page > QUIET_MAX_PAGES) return
        val filters = s.filters
        val pages = s.list.page.coerceAtLeast(1)
        loadJob?.cancel()
        loadJob = viewModelScope.launch {
            var list = PagedList()
            for (page in 1..pages) {
                val result = attempt { search.search(filters.category, page, PAGE_SIZE, filters.searchParams()) }.getOrNull() ?: return@launch
                list = list.append(result)
                if (list.endReached) break
            }
            _state.update {
                if (it.filters != filters || it.status != LoadStatus.Ready) it
                else it.copy(list = list, loadedAt = nowMillis(), loadMoreFailed = false)
            }
        }
    }

    fun retry() {
        if (_state.value.districts.isEmpty()) loadDistricts()
        if (_state.value.types.isEmpty()) loadTypes(_state.value.filters.category)
        reload()
    }

    /** The filter sheet needs districts; fetch them again if the first try failed or the app language changed. */
    fun ensureDistricts() {
        if (_state.value.districts.isEmpty() || districtsLang != appLanguage()) loadDistricts()
    }

    fun loadMore() {
        val s = _state.value
        if (s.status != LoadStatus.Ready || s.loadingMore || s.list.endReached) return
        val filters = s.filters
        val page = s.list.nextPage
        _state.update { it.copy(loadingMore = true, loadMoreFailed = false) }
        loadJob = viewModelScope.launch {
            attempt { search.search(filters.category, page, PAGE_SIZE, filters.searchParams()) }
                .onSuccess { result -> _state.update { it.copy(list = it.list.append(result), loadingMore = false) } }
                .onFailure { _state.update { it.copy(loadingMore = false, loadMoreFailed = true) } }
        }
    }

    fun onQueryChange(text: String) {
        _state.update { it.copy(queryText = text.take(100)) }
        queryJob?.cancel()
        queryJob = viewModelScope.launch {
            delay(QUERY_DEBOUNCE_MS)
            applyQuery()
        }
    }

    fun submitQuery() {
        queryJob?.cancel()
        applyQuery()
    }

    fun setCategory(category: Category) {
        val current = _state.value.filters
        if (current.category == category) return
        setFilters(current.withCategory(category))
        loadTypes(category)
    }

    fun setDealType(dealType: DealType) = setFilters(_state.value.filters.copy(dealType = dealType))

    fun setWholesale(wholesale: Wholesale) = setFilters(_state.value.filters.copy(wholesale = wholesale))

    fun setTypeId(typeId: Int?) = setFilters(_state.value.filters.copy(typeId = typeId))

    /** Tapping the selected tile again shows everything. */
    fun selectTile(tile: MarketTile) {
        val s = _state.value
        val next = if (s.filters.tile == tile) null else tile
        setFilters(s.filters.copy(tile = next, tileTarget = next?.target(s.types)))
    }

    fun applyFilters(filters: BrowseFilters) = setFilters(filters)

    fun clearFilters() {
        queryJob?.cancel()
        _state.update { it.copy(queryText = "") }
        setFilters(_state.value.filters.cleared())
    }

    fun saveSearch(label: String) {
        val s = _state.value
        if (!s.signedIn || s.saving) return
        _state.update { it.copy(saving = true) }
        viewModelScope.launch {
            attempt { api.createSavedSearch(label.trim().take(60), s.filters.toSavedQuery()) }
                .onSuccess { _state.update { it.copy(saving = false, notice = BrowseNotice.SearchSaved) } }
                .onFailure { e -> _state.update { it.copy(saving = false, notice = BrowseNotice.Failed(listingsErrorOf(e))) } }
        }
    }

    /** "Zəng et" on a service card: reveals the seller's number, then the screen opens the dialer. */
    fun contact(listingId: String) {
        if (_state.value.contactLoadingId != null) return
        _state.update { it.copy(contactLoadingId = listingId) }
        viewModelScope.launch {
            attempt { api.contact(listingId, "phone") }
                .onSuccess { info -> _state.update { it.copy(contactLoadingId = null, dialPhone = info.phone) } }
                .onFailure { e -> _state.update { it.copy(contactLoadingId = null, notice = BrowseNotice.Failed(listingsErrorOf(e))) } }
        }
    }

    fun dialHandled() = _state.update { it.copy(dialPhone = null) }

    fun noticeShown() = _state.update { it.copy(notice = null) }

    private fun openSaved(filters: BrowseFilters) {
        queryJob?.cancel()
        val oldCategory = _state.value.filters.category
        _state.update { it.copy(queryText = filters.q) }
        setFilters(filters)
        if (filters.category != oldCategory) loadTypes(filters.category)
    }

    private fun applyQuery() {
        val q = _state.value.queryText.trim()
        val filters = _state.value.filters
        if (q != filters.q) setFilters(filters.copy(q = q))
    }

    private fun setFilters(filters: BrowseFilters) {
        _state.update { it.copy(filters = filters) }
        reload()
    }

    private fun reload(refreshing: Boolean = false) {
        loadJob?.cancel()
        val filters = _state.value.filters
        _state.update {
            it.copy(
                status = if (refreshing) LoadStatus.Refreshing else LoadStatus.Loading,
                list = if (refreshing) it.list else PagedList(),
                error = null,
                loadingMore = false,
                loadMoreFailed = false,
            )
        }
        loadJob = viewModelScope.launch {
            attempt { search.search(filters.category, 1, PAGE_SIZE, filters.searchParams()) }
                .onSuccess { page ->
                    _state.update { it.copy(list = PagedList().append(page), status = LoadStatus.Ready, loadedAt = nowMillis()) }
                }
                .onFailure { e ->
                    _state.update {
                        // A failed pull-to-refresh keeps what is on screen and says so in a snackbar.
                        if (refreshing && it.list.items.isNotEmpty()) it.copy(status = LoadStatus.Ready, notice = BrowseNotice.Failed(listingsErrorOf(e)))
                        else it.copy(status = LoadStatus.Error, error = listingsErrorOf(e))
                    }
                }
        }
    }

    private fun loadDistricts() {
        if (districtsJob?.isActive == true) return
        val lang = appLanguage()
        districtsJob = viewModelScope.launch {
            attempt { api.districts(lang) }.onSuccess { list -> districtsLang = lang; _state.update { it.copy(districts = list) } }
        }
    }

    private fun loadTypes(category: Category) {
        typesJob?.cancel()
        typesJob = viewModelScope.launch {
            attempt { api.types(category.api) }.onSuccess { list ->
                val s = _state.value
                _state.update { it.copy(types = list) }
                // A tile chosen before the types arrived may now map to a real type (e.g. Quş).
                val tile = s.filters.tile
                if (tile != null && s.filters.category == category) {
                    val target = tile.target(list)
                    if (target != s.filters.tileTarget) setFilters(s.filters.copy(tileTarget = target))
                }
            }
        }
    }

    private companion object {
        const val QUERY_DEBOUNCE_MS = 700L
    }
}
