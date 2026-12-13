package az.kendli.feature.listings

import androidx.lifecycle.ViewModel
import androidx.lifecycle.viewModelScope
import az.kendli.core.model.Category
import az.kendli.core.model.ListingCard
import az.kendli.core.network.KendliApi
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.flow.asStateFlow
import kotlinx.coroutines.flow.update
import kotlinx.coroutines.launch

data class ListingsUiState(
    val items: List<ListingCard> = emptyList(),
    val loading: Boolean = true,
    val loadingMore: Boolean = false,
    val error: Boolean = false,
    val nextCursor: String? = null,
)

class ListingsViewModel(private val api: KendliApi, private val category: Category?) : ViewModel() {
    private val _state = MutableStateFlow(ListingsUiState())
    val state: StateFlow<ListingsUiState> = _state.asStateFlow()

    init { refresh() }

    fun refresh() = viewModelScope.launch {
        _state.update { it.copy(loading = true, error = false) }
        runCatching { api.listings(category) }
            .onSuccess { page -> _state.value = ListingsUiState(items = page.items, loading = false, nextCursor = page.nextCursor) }
            .onFailure { _state.update { it.copy(loading = false, error = true) } }
    }

    fun loadMore() {
        val s = _state.value
        val cursor = s.nextCursor ?: return
        if (s.loadingMore) return
        viewModelScope.launch {
            _state.update { it.copy(loadingMore = true) }
            runCatching { api.listings(category, cursor) }
                .onSuccess { page -> _state.update { it.copy(items = it.items + page.items, nextCursor = page.nextCursor, loadingMore = false) } }
                .onFailure { _state.update { it.copy(loadingMore = false) } }
        }
    }
}
