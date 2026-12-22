package az.sifte.feature.post

import androidx.compose.runtime.Composable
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
