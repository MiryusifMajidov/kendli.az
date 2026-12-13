package az.kendli.feature.post

import android.annotation.SuppressLint
import android.content.Context
import android.content.pm.PackageManager
import android.location.Location
import android.location.LocationListener
import android.location.LocationManager
import android.os.Build
import android.os.Bundle
import android.os.CancellationSignal
import android.os.Looper
import androidx.core.content.ContextCompat
import az.kendli.core.ui.LatLng
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.suspendCancellableCoroutine
import kotlinx.coroutines.withContext
import kotlinx.coroutines.withTimeoutOrNull
import kotlin.coroutines.resume

/** "Mənim yerim": the phone's position from the platform LocationManager (no Play services needed). */
class DeviceLocation(private val context: Context) {

    private val manager: LocationManager? get() = context.getSystemService(Context.LOCATION_SERVICE) as? LocationManager

    fun hasPermission(): Boolean =
        ContextCompat.checkSelfPermission(context, android.Manifest.permission.ACCESS_FINE_LOCATION) == PackageManager.PERMISSION_GRANTED ||
            ContextCompat.checkSelfPermission(context, android.Manifest.permission.ACCESS_COARSE_LOCATION) == PackageManager.PERMISSION_GRANTED

    fun isEnabled(): Boolean {
        val m = manager ?: return false
        return runCatching { m.isProviderEnabled(LocationManager.GPS_PROVIDER) || m.isProviderEnabled(LocationManager.NETWORK_PROVIDER) }.getOrDefault(false)
    }

    /** A fresh-enough last known fix, otherwise one new fix (up to 20 s). Null when nothing is available. */
    @SuppressLint("MissingPermission")
    suspend fun current(): LatLng? {
        val m = manager ?: return null
        if (!hasPermission()) return null
        val providers = runCatching { m.getProviders(true) }.getOrDefault(emptyList())
            .filter { it == LocationManager.GPS_PROVIDER || it == LocationManager.NETWORK_PROVIDER || it == LocationManager.PASSIVE_PROVIDER }
        val last = withContext(Dispatchers.IO) {
            providers.mapNotNull { runCatching { m.getLastKnownLocation(it) }.getOrNull() }.maxByOrNull { it.time }
        }
        if (last != null && System.currentTimeMillis() - last.time < FRESH_MS) return last.toLatLng()

        val provider = when {
            LocationManager.NETWORK_PROVIDER in providers -> LocationManager.NETWORK_PROVIDER
            LocationManager.GPS_PROVIDER in providers -> LocationManager.GPS_PROVIDER
            else -> return last?.toLatLng()
        }
        val fresh = withTimeoutOrNull(TIMEOUT_MS) { singleFix(m, provider) }
        return (fresh ?: last)?.toLatLng()
    }

    @SuppressLint("MissingPermission")
    private suspend fun singleFix(m: LocationManager, provider: String): Location? = suspendCancellableCoroutine { cont ->
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.R) {
            val signal = CancellationSignal()
            cont.invokeOnCancellation { signal.cancel() }
            runCatching {
                m.getCurrentLocation(provider, signal, ContextCompat.getMainExecutor(context)) { location ->
                    if (cont.isActive) cont.resume(location)
                }
            }.onFailure { if (cont.isActive) cont.resume(null) }
        } else {
            val listener = object : LocationListener {
                override fun onLocationChanged(location: Location) { if (cont.isActive) cont.resume(location) }
                @Deprecated("Required on API < 29")
                override fun onStatusChanged(provider: String?, status: Int, extras: Bundle?) = Unit
                override fun onProviderEnabled(provider: String) = Unit
                override fun onProviderDisabled(provider: String) { if (cont.isActive) cont.resume(null) }
            }
            cont.invokeOnCancellation { runCatching { m.removeUpdates(listener) } }
            runCatching {
                @Suppress("DEPRECATION")
                m.requestSingleUpdate(provider, listener, Looper.getMainLooper())
            }.onFailure { if (cont.isActive) cont.resume(null) }
        }
    }

    private fun Location.toLatLng() = LatLng(latitude, longitude)

    private companion object {
        const val FRESH_MS = 10 * 60 * 1000L
        const val TIMEOUT_MS = 20_000L
    }
}
