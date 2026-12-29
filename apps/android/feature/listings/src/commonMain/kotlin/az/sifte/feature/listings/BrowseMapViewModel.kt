package az.sifte.feature.listings

import az.sifte.core.network.SifteJson
import az.sifte.core.ui.nowMillis
import androidx.lifecycle.SavedStateHandle
import androidx.lifecycle.ViewModel
import androidx.lifecycle.viewModelScope
import androidx.navigation.toRoute
import az.sifte.core.model.Category
import az.sifte.core.navigation.BrowseMapRoute
import kotlinx.coroutines.FlowPreview
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.flow.asStateFlow
import kotlinx.coroutines.flow.collectLatest
import kotlinx.coroutines.flow.combine
import kotlinx.coroutines.flow.debounce
import kotlinx.coroutines.flow.distinctUntilChanged
import kotlinx.coroutines.flow.update
import kotlinx.coroutines.launch

data class MapUiState(
    val category: Category? = null,
    /** The list's filters narrow the pins too. */
    val filtered: Boolean = false,
    val points: List<MapPoint> = emptyList(),
    val loading: Boolean = true,
    val error: ListingsError? = null,
    val selected: MapPoint? = null,
    /** When the pins were last loaded (epoch millis; 0 = never), for the 2-minute rule. */
    val loadedAt: Long = 0L,
) {
    /** Loaded, nothing failed, and no listing is in view. */
    val isEmpty: Boolean get() = !loading && error == null && points.isEmpty()
}

/** The map with the pins of the same listings as the list shown with [filters]. */
internal fun mapRouteOf(filters: BrowseFilters): BrowseMapRoute =
    BrowseMapRoute(filters.category.api, filters.mapParams().takeIf { it.isNotEmpty() }?.let { SifteJson.encodeToString(it) })

internal fun mapFiltersOf(route: BrowseMapRoute): Map<String, String> =
    route.filters?.let { json -> runCatching { SifteJson.decodeFromString<Map<String, String>>(json) }.getOrNull() }.orEmpty()

/** Price pins for the visible part of the map, reloaded 400 ms after the user stops moving it. */
@OptIn(FlowPreview::class)
class BrowseMapViewModel(handle: SavedStateHandle, private val api: ListingsApi) : ViewModel() {

    private val route = handle.toRoute<BrowseMapRoute>()
    private val category: Category? = categoryOf(route.category)
    private val filters: Map<String, String> = mapFiltersOf(route)
    private val _state = MutableStateFlow(MapUiState(category = category, filtered = filters.isNotEmpty()))
    val state: StateFlow<MapUiState> = _state.asStateFlow()

    private val bbox = MutableStateFlow(AzBounds.whole)
    /** Bumped by [retry]; goes through the same cancel-latest pipeline so two loads never race. */
    private val retries = MutableStateFlow(0)

    init {
        viewModelScope.launch {
            bbox.debounce(BOUNDS_DEBOUNCE_MS).distinctUntilChanged()
                .combine(retries) { box, _ -> box }
                .collectLatest { load(it) }
        }
    }

    /** The area last on screen; the map opens there again after a listing or a rotation. */
    private var viewed: MapArea? = null

    /** null until the user has seen the map once. */
    internal fun camera(widthPx: Int): MapCamera? = viewed?.camera(widthPx)

    fun onBounds(west: Double, south: Double, east: Double, north: Double) {
        clampBbox(west, south, east, north)?.let {
            bbox.value = it
            viewed = MapArea(west, south, east, north)
        }
    }

    fun select(id: String) = _state.update { s -> s.copy(selected = s.points.firstOrNull { it.id == id }) }

    fun clearSelection() = _state.update { it.copy(selected = null) }

    fun retry() = retries.update { it + 1 }

    /** The refresh button, and coming back after a while: the pins of the same area again. */
    fun refresh() {
        if (_state.value.loading) return
        retry()
    }

    private suspend fun load(box: String) {
        _state.update { it.copy(loading = true, error = null) }
        attempt { api.mapPoints(box, category?.api, filters) }
            .onSuccess { points ->
                _state.update { s ->
                    // Keep the open card if its pin is still on the map.
                    s.copy(points = points, loading = false, loadedAt = nowMillis(), selected = s.selected?.takeIf { sel -> points.any { it.id == sel.id } })
                }
            }
            .onFailure { e -> _state.update { it.copy(loading = false, error = listingsErrorOf(e)) } }
    }

    private companion object {
        const val BOUNDS_DEBOUNCE_MS = 400L
    }
}
