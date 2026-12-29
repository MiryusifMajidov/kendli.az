package az.sifte.feature.post

import androidx.compose.runtime.Composable
import kotlin.math.round
import az.sifte.core.ui.LatLng
import org.koin.core.module.Module

/** "Mənim yerim": the phone's own position. */
interface DeviceLocation {
    fun hasPermission(): Boolean
    /** False when location is switched off for the whole phone. */
    fun isEnabled(): Boolean
    /** A fresh-enough last known fix, otherwise one new fix (up to 20 s). Null when nothing is available. */
    suspend fun current(): LatLng?
}

internal expect val postPlatformModule: Module

/** Asks the system question; the result says whether at least an approximate position is allowed. */
@Composable
internal expect fun rememberLocationPermission(onAnswer: (Boolean) -> Unit): () -> Unit

/**
 * The pin "Mənim yerim" puts on the map. Everyone sees it, and people press the button at home, so only land gets the
 * exact position; the rest is rounded to about 1 km. A pin placed by hand stays where it was put.
 */
internal fun pinFor(category: PostCategory?, here: LatLng): LatLng =
    if (category == PostCategory.Land) here else LatLng(round(here.lat * 100) / 100, round(here.lng * 100) / 100)
