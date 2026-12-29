package az.sifte.core.ui

import androidx.compose.runtime.Composable
import androidx.compose.ui.Modifier

data class MapPin(val id: String, val lat: Double, val lng: Double, val label: String? = null)
data class LatLng(val lat: Double, val lng: Double)

/**
 * OpenStreetMap on Android (osmdroid), Apple Maps on iPhone. Shows price pins, or — with [onPick] — lets a seller tap to place one pin.
 * [onBounds] reports west,south,east,north after the user pans or zooms.
 */
@Composable
expect fun OsmMap(
    modifier: Modifier = Modifier,
    center: LatLng? = null,
    zoom: Double = 8.0,
    pins: List<MapPin> = emptyList(),
    picked: LatLng? = null,
    onPick: ((LatLng) -> Unit)? = null,
    onPinClick: ((MapPin) -> Unit)? = null,
    onBounds: ((west: Double, south: Double, east: Double, north: Double) -> Unit)? = null,
    /** A land plot outline (closed automatically), drawn in green with its corners. */
    polygon: List<LatLng> = emptyList(),
    /** When this changes (e.g. the seller picked a district), the map flies there at [focusZoom]. */
    focus: LatLng? = null,
    focusZoom: Double = 13.0,
    /** Bump to fly to the same [focus] again after the user moved the map away. */
    focusVersion: Int = 0,
)
