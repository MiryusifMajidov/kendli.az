package az.sifte.feature.profile

import az.sifte.core.ui.nowMillis
import androidx.lifecycle.ViewModel
import androidx.lifecycle.viewModelScope
import kotlinx.coroutines.CancellationException
import kotlinx.coroutines.async
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.flow.asStateFlow
import kotlinx.coroutines.flow.update
import kotlinx.coroutines.launch

data class StatsUiState(
    val loading: Boolean = true,
    val error: ProfileError? = null,
    val stats: ListingStats? = null,
    val listing: FullListing? = null,
    val markingSold: Boolean = false,
    val actionError: ProfileError? = null,
    /** One-shot: the listing was just marked sold. */
    val soldNotice: Boolean = false,
    /** Pull to refresh is running. */
    val refreshing: Boolean = false,
    /** When the numbers were last loaded (epoch millis; 0 = never), for the 2-minute rule. */
    val loadedAt: Long = 0L,
) {
    val status: ListingStatus? get() = listing?.let { ListingStatus.of(it.status) }
}

/** Numbers for one of my listings (GET /listings/:id/stats) plus its title and status for the actions. */
class StatsViewModel(private val listingId: String, private val api: ProfileApi) : ViewModel() {
    private val _state = MutableStateFlow(StatsUiState())
    val state: StateFlow<StatsUiState> = _state.asStateFlow()

    init { load() }

    fun load() {
        _state.update { it.copy(loading = true, error = null) }
        viewModelScope.launch {
            try {
                val listing = async { runCatching { api.fullListing(listingId).listing }.getOrNull() }
                val stats = api.listingStats(listingId)
                _state.update { it.copy(loading = false, stats = stats, listing = listing.await(), loadedAt = nowMillis()) }
            } catch (e: CancellationException) {
                throw e
            } catch (e: Exception) {
                _state.update { it.copy(loading = false, error = profileErrorOf(e)) }
            }
        }
    }

    /** Pull to refresh ([quiet] = false) or a background reload: the old numbers stay until the new ones arrive. */
    fun refresh(quiet: Boolean = false) {
        val s = _state.value
        if (s.loading || s.refreshing) return
        if (s.stats == null) {
            if (!quiet) load()
            return
        }
        if (!quiet) _state.update { it.copy(refreshing = true) }
        viewModelScope.launch {
            try {
                val listing = async { runCatching { api.fullListing(listingId).listing }.getOrNull() }
                val stats = api.listingStats(listingId)
                _state.update {
                    it.copy(refreshing = false, stats = stats, listing = listing.await() ?: it.listing, loadedAt = nowMillis())
                }
            } catch (e: CancellationException) {
                throw e
            } catch (e: Exception) {
                _state.update { if (quiet) it.copy(refreshing = false) else it.copy(refreshing = false, actionError = profileErrorOf(e)) }
            }
        }
    }

    fun markSold() {
        if (_state.value.markingSold) return
        _state.update { it.copy(markingSold = true, actionError = null) }
        viewModelScope.launch {
            try {
                api.markSold(listingId)
                _state.update { it.copy(markingSold = false, soldNotice = true, listing = it.listing?.copy(status = ListingStatus.Sold.api)) }
            } catch (e: CancellationException) {
                throw e
            } catch (e: Exception) {
                _state.update { it.copy(markingSold = false, actionError = profileErrorOf(e)) }
            }
        }
    }

    fun actionErrorShown() = _state.update { it.copy(actionError = null) }

    fun soldNoticeShown() = _state.update { it.copy(soldNotice = false) }
}
