package az.kendli.feature.profile

import androidx.lifecycle.ViewModel
import androidx.lifecycle.viewModelScope
import az.kendli.core.model.ListingCard
import kotlinx.coroutines.CancellationException
import kotlinx.coroutines.Job
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.flow.asStateFlow
import kotlinx.coroutines.flow.update
import kotlinx.coroutines.launch

data class SavedListingsUiState(
    val kind: String,
    val loading: Boolean = true,
    val error: ProfileError? = null,
    val items: List<ListingCard> = emptyList(),
    val nextCursor: String? = null,
    val loadingMore: Boolean = false,
    val removingId: String? = null,
    val notice: ProfileError? = null,
    /** Pull to refresh is running. */
    val refreshing: Boolean = false,
)

/** Saxlanılanlar (/me/saves) or Bəyəndiklərim (/me/likes), with a remove action per card. */
class SavedListingsViewModel(kind: String, private val api: ProfileApi) : ViewModel() {
    private val _state = MutableStateFlow(SavedListingsUiState(kind = if (kind == SavedKind.LIKES) SavedKind.LIKES else SavedKind.SAVES))
    val state: StateFlow<SavedListingsUiState> = _state.asStateFlow()
    private var loadJob: Job? = null

    init { load() }

    fun load() {
        loadJob?.cancel()
        _state.update { it.copy(loading = true, error = null) }
        loadJob = viewModelScope.launch {
            try {
                val page = api.reacted(_state.value.kind)
                _state.update { it.copy(loading = false, items = page.items.map { r -> r.toCard() }, nextCursor = page.nextCursor) }
            } catch (e: CancellationException) {
                throw e
            } catch (e: Exception) {
                _state.update { it.copy(loading = false, error = profileErrorOf(e)) }
            }
        }
    }

    /**
     * Pull to refresh ([quiet] = false, with the indicator), or quietly when the user comes back from a
     * listing (an unlike or unsave there removes the card here). The old cards stay until the new ones arrive.
     */
    fun refresh(quiet: Boolean = false) {
        val s = _state.value
        if (s.loading || s.refreshing || s.removingId != null) return
        if (s.items.isEmpty() && !quiet) {
            load()
            return
        }
        loadJob?.cancel()
        if (!quiet) _state.update { it.copy(refreshing = true) }
        loadJob = viewModelScope.launch {
            try {
                val page = api.reacted(_state.value.kind)
                _state.update {
                    it.copy(refreshing = false, error = null, items = page.items.map { r -> r.toCard() }, nextCursor = page.nextCursor, loadingMore = false)
                }
            } catch (e: CancellationException) {
                _state.update { it.copy(refreshing = false) }
                throw e
            } catch (e: Exception) {
                _state.update { if (quiet) it.copy(refreshing = false) else it.copy(refreshing = false, notice = profileErrorOf(e)) }
            }
        }
    }

    fun loadMore() {
        val s = _state.value
        val cursor = s.nextCursor ?: return
        if (s.loadingMore || s.loading) return
        _state.update { it.copy(loadingMore = true) }
        viewModelScope.launch {
            try {
                val page = api.reacted(s.kind, cursor)
                _state.update { st ->
                    val known = st.items.map { it.id }.toSet()
                    st.copy(loadingMore = false, items = st.items + page.items.map { it.toCard() }.filterNot { it.id in known }, nextCursor = page.nextCursor)
                }
            } catch (e: CancellationException) {
                throw e
            } catch (e: Exception) {
                _state.update { it.copy(loadingMore = false, notice = profileErrorOf(e)) }
            }
        }
    }

    /** Removes the card at once; puts it back if the server refuses. */
    fun remove(id: String) {
        val s = _state.value
        if (s.removingId != null) return
        val index = s.items.indexOfFirst { it.id == id }
        if (index < 0) return
        val card = s.items[index]
        _state.update { it.copy(removingId = id, items = it.items.filterNot { c -> c.id == id }) }
        viewModelScope.launch {
            try {
                api.removeReaction(s.kind, id)
                _state.update { it.copy(removingId = null) }
            } catch (e: CancellationException) {
                throw e
            } catch (e: Exception) {
                _state.update { st ->
                    val restored = st.items.toMutableList().apply { add(index.coerceAtMost(size), card) }
                    st.copy(removingId = null, items = restored, notice = profileErrorOf(e))
                }
            }
        }
    }

    fun noticeShown() = _state.update { it.copy(notice = null) }
}
