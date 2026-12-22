package az.sifte.feature.post

import androidx.activity.compose.rememberLauncherForActivityResult
import androidx.activity.result.contract.ActivityResultContracts
import androidx.compose.runtime.Composable
import org.koin.android.ext.koin.androidContext
import org.koin.core.module.Module
import org.koin.dsl.module
import az.sifte.core.ui.nowMillis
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
import az.sifte.core.ui.LatLng
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.suspendCancellableCoroutine
import kotlinx.coroutines.withContext
import kotlinx.coroutines.withTimeoutOrNull
import kotlin.coroutines.resume

/** The platform LocationManager: no Play services needed. */
class AndroidDeviceLocation(private val context: Context) : DeviceLocation {

    private val manager: LocationManager? get() = context.getSystemService(Context.LOCATION_SERVICE) as? LocationManager

    override fun hasPermission(): Boolean =
        ContextCompat.checkSelfPermission(context, android.Manifest.permission.ACCESS_FINE_LOCATION) == PackageManager.PERMISSION_GRANTED ||
            ContextCompat.checkSelfPermission(context, android.Manifest.permission.ACCESS_COARSE_LOCATION) == PackageManager.PERMISSION_GRANTED

    override fun isEnabled(): Boolean {
        val m = manager ?: return false
        return runCatching { m.isProviderEnabled(LocationManager.GPS_PROVIDER) || m.isProviderEnabled(LocationManager.NETWORK_PROVIDER) }.getOrDefault(false)
    }

    @SuppressLint("MissingPermission")
    override suspend fun current(): LatLng? {
        val m = manager ?: return null
        if (!hasPermission()) return null
        val providers = runCatching { m.getProviders(true) }.getOrDefault(emptyList())
            .filter { it == LocationManager.GPS_PROVIDER || it == LocationManager.NETWORK_PROVIDER || it == LocationManager.PASSIVE_PROVIDER }
        val last = withContext(Dispatchers.IO) {
            providers.mapNotNull { runCatching { m.getLastKnownLocation(it) }.getOrNull() }.maxByOrNull { it.time }
        }
        if (last != null && nowMillis() - last.time < FRESH_MS) return last.toLatLng()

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

internal actual val postPlatformModule: Module = module { single<DeviceLocation> { AndroidDeviceLocation(androidContext()) } }

@Composable
internal actual fun rememberLocationPermission(onAnswer: (Boolean) -> Unit): () -> Unit {
    val launcher = rememberLauncherForActivityResult(ActivityResultContracts.RequestMultiplePermissions()) { result ->
        onAnswer(result.values.any { it })
    }
    return { launcher.launch(arrayOf(android.Manifest.permission.ACCESS_FINE_LOCATION, android.Manifest.permission.ACCESS_COARSE_LOCATION)) }
}
