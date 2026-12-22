package az.sifte.feature.listings

import az.sifte.core.ui.nowMillis
import androidx.lifecycle.ViewModel
import androidx.lifecycle.viewModelScope
import az.sifte.core.network.SessionManager
import kotlinx.coroutines.Job
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.flow.asStateFlow
import kotlinx.coroutines.flow.update
import kotlinx.coroutines.launch

data class SavedSearchesUiState(
    val status: LoadStatus = LoadStatus.Loading,
    val items: List<SavedSearch> = emptyList(),
    val deletingId: String? = null,
    val notice: ListingsError? = null,
    /** When the list was last loaded (epoch millis; 0 = never), for the 2-minute rule. */
    val loadedAt: Long = 0L,
)

class SavedSearchesViewModel(
    private val api: ListingsApi,
    private val session: SessionManager,
    private val launcher: BrowseLauncher,
) : ViewModel() {

    private val _state = MutableStateFlow(SavedSearchesUiState())
    val state: StateFlow<SavedSearchesUiState> = _state.asStateFlow()
    private var loadJob: Job? = null

    init {
        viewModelScope.launch {
            session.signedIn.collect { signedIn ->
                if (signedIn == true) load() else _state.value = SavedSearchesUiState()
            }
        }
    }

    fun load() = load(quiet = false)

    /** In the background (back after a while): no spinner, failures ignored. */
    fun refreshQuietly() {
        if (_state.value.status == LoadStatus.Ready && loadJob?.isActive != true) load(quiet = true)
    }

    private fun load(quiet: Boolean) {
        loadJob?.cancel()
        if (!quiet) _state.update { it.copy(status = if (it.items.isEmpty()) LoadStatus.Loading else LoadStatus.Refreshing) }
        loadJob = viewModelScope.launch {
            attempt { api.savedSearches() }
                .onSuccess { list -> _state.update { it.copy(status = LoadStatus.Ready, items = list, loadedAt = nowMillis()) } }
                .onFailure { e ->
                    if (quiet) return@onFailure
                    _state.update {
                        if (it.items.isEmpty()) it.copy(status = LoadStatus.Error)
                        else it.copy(status = LoadStatus.Ready, notice = listingsErrorOf(e))
                    }
                }
        }
    }

    fun delete(id: String) {
        if (_state.value.deletingId != null) return
        _state.update { it.copy(deletingId = id) }
        viewModelScope.launch {
            attempt { api.deleteSavedSearch(id) }
                .onSuccess { _state.update { s -> s.copy(deletingId = null, items = s.items.filterNot { it.id == id }) } }
                .onFailure { e ->
                    val error = listingsErrorOf(e)
                    _state.update { s ->
                        // Already gone on the server: drop it here too.
                        if (error == ListingsError.NotFound) s.copy(deletingId = null, items = s.items.filterNot { it.id == id })
                        else s.copy(deletingId = null, notice = error)
                    }
                }
        }
    }

    /** Leaves the saved filters for the right tab and tells the screen which tab to open. */
    fun open(search: SavedSearch): BrowseTab {
        val filters = BrowseFilters.fromSavedQuery(search.query)
        launcher.open(filters)
        return tabFor(filters.category)
    }

    fun noticeShown() = _state.update { it.copy(notice = null) }
}
