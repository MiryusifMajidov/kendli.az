package az.kendli.feature.detail

import androidx.lifecycle.SavedStateHandle
import androidx.lifecycle.ViewModel
import androidx.lifecycle.viewModelScope
import androidx.navigation.toRoute
import az.kendli.core.model.ListingCard
import az.kendli.core.navigation.SellerRoute
import az.kendli.feature.detail.data.DetailApi
import az.kendli.feature.detail.data.PublicProfile
import kotlinx.coroutines.CancellationException
import kotlinx.coroutines.Job
import kotlinx.coroutines.async
import kotlinx.coroutines.coroutineScope
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.flow.asStateFlow
import kotlinx.coroutines.flow.update
import kotlinx.coroutines.launch

data class SellerUiState(
    val loading: Boolean = true,
    val error: DetailError? = null,
    val profile: PublicProfile? = null,
    val listings: List<ListingCard> = emptyList(),
    val nextCursor: String? = null,
    val loadingMore: Boolean = false,
    val moreFailed: Boolean = false,
    /** Pull to refresh is running. */
    val refreshing: Boolean = false,
    /** When the profile and listings were last loaded (epoch millis; 0 = never), for the 2-minute rule. */
    val loadedAt: Long = 0L,
)

class SellerViewModel(savedStateHandle: SavedStateHandle, private val api: DetailApi) : ViewModel() {

    val userId: String = savedStateHandle.toRoute<SellerRoute>().userId
    private val _state = MutableStateFlow(SellerUiState())
    val state: StateFlow<SellerUiState> = _state.asStateFlow()

    private var loadJob: Job? = null

    init { load() }

    fun load() {
        // A second tap on "retry" restarts the load instead of racing it.
        loadJob?.cancel()
        loadJob = viewModelScope.launch {
            _state.update { it.copy(loading = true, error = null) }
            try {
                val (profile, page) = coroutineScope {
                    val profile = async { api.profile(userId) }
                    val page = async { api.userListings(userId) }
                    profile.await() to page.await()
                }
                _state.update {
                    SellerUiState(
                        loading = false, profile = profile, listings = page.items, nextCursor = page.nextCursor,
                        loadedAt = System.currentTimeMillis(),
                    )
                }
            } catch (e: CancellationException) {
                throw e
            } catch (e: Throwable) {
                val error = detailErrorOf(e).let { if (it == DetailError.ListingNotFound) DetailError.UserNotFound else it }
                _state.update { it.copy(loading = false, error = error) }
            }
        }
    }

    /** Pull to refresh ([quiet] = false) or a background reload: what is on screen stays until the new data arrives. */
    fun refresh(quiet: Boolean = false) {
        val s = _state.value
        if (s.refreshing || s.loading) return
        if (s.profile == null) {
            if (!quiet) load()
            return
        }
        loadJob?.cancel()
        if (!quiet) _state.update { it.copy(refreshing = true) }
        loadJob = viewModelScope.launch {
            try {
                val (profile, page) = coroutineScope {
                    val profile = async { api.profile(userId) }
                    val page = async { api.userListings(userId) }
                    profile.await() to page.await()
                }
                _state.update {
                    SellerUiState(
                        loading = false, profile = profile, listings = page.items, nextCursor = page.nextCursor,
                        loadedAt = System.currentTimeMillis(),
                    )
                }
            } catch (e: CancellationException) {
                _state.update { it.copy(refreshing = false) }
                throw e
            } catch (e: Throwable) {
                _state.update { it.copy(refreshing = false) }
            }
        }
    }

    fun loadMore() {
        val s = _state.value
        val cursor = s.nextCursor ?: return
        if (s.loadingMore) return
        viewModelScope.launch {
            _state.update { it.copy(loadingMore = true, moreFailed = false) }
            try {
                val page = api.userListings(userId, cursor)
                _state.update {
                    it.copy(
                        loadingMore = false,
                        listings = (it.listings + page.items).distinctBy { card -> card.id },
                        nextCursor = page.nextCursor,
                    )
                }
            } catch (e: CancellationException) {
                throw e
            } catch (e: Throwable) {
                _state.update { it.copy(loadingMore = false, moreFailed = true) }
            }
        }
    }
}
