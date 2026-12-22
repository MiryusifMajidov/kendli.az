@file:OptIn(ExperimentalForeignApi::class)

package az.sifte.feature.post

import androidx.compose.runtime.Composable
import androidx.compose.runtime.SideEffect
import androidx.compose.runtime.remember
import az.sifte.core.ui.LatLng
import kotlin.coroutines.resume
import kotlinx.cinterop.ExperimentalForeignApi
import kotlinx.cinterop.ObjCSignatureOverride
import kotlinx.cinterop.useContents
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.suspendCancellableCoroutine
import kotlinx.coroutines.withContext
import kotlinx.coroutines.withTimeoutOrNull
import org.koin.core.module.Module
import org.koin.dsl.module
import platform.CoreLocation.CLLocation
import platform.CoreLocation.CLLocationManager
import platform.CoreLocation.CLLocationManagerDelegateProtocol
import platform.CoreLocation.kCLAuthorizationStatusAuthorizedAlways
import platform.CoreLocation.kCLAuthorizationStatusAuthorizedWhenInUse
import platform.CoreLocation.kCLAuthorizationStatusNotDetermined
import platform.CoreLocation.kCLLocationAccuracyHundredMeters
import platform.Foundation.NSError
import platform.Foundation.timeIntervalSinceNow
import platform.darwin.NSObject

internal actual val postPlatformModule: Module = module { single<DeviceLocation> { IosDeviceLocation() } }

private const val FRESH_SECONDS = 10 * 60.0
private const val TIMEOUT_MS = 20_000L

private fun CLLocationManager.isAllowed() =
    authorizationStatus == kCLAuthorizationStatusAuthorizedWhenInUse || authorizationStatus == kCLAuthorizationStatusAuthorizedAlways

private class IosDeviceLocation : DeviceLocation {
    override fun hasPermission(): Boolean = CLLocationManager().isAllowed()

    /** Asking the system here would block the main thread; when it is off, no fix arrives and the screen says so. */
    override fun isEnabled(): Boolean = true

    override suspend fun current(): LatLng? = withContext(Dispatchers.Main) {
        val manager = CLLocationManager()
        if (!manager.isAllowed()) return@withContext null
        val last = manager.location
        if (last != null && -(last.timestamp.timeIntervalSinceNow) < FRESH_SECONDS) return@withContext last.toLatLng()
        // Held here for as long as the request runs: the manager keeps its delegate weakly.
        val delegate = FixDelegate()
        val fresh = withTimeoutOrNull(TIMEOUT_MS) {
            suspendCancellableCoroutine<CLLocation?> { cont ->
                delegate.onResult = { if (cont.isActive) cont.resume(it) }
                manager.delegate = delegate
                manager.desiredAccuracy = kCLLocationAccuracyHundredMeters
                manager.requestLocation()
            }
        }
        manager.delegate = null
        (fresh ?: last)?.toLatLng()
    }

    private fun CLLocation.toLatLng(): LatLng = coordinate.useContents { LatLng(latitude, longitude) }
}

private class FixDelegate : NSObject(), CLLocationManagerDelegateProtocol {
    var onResult: (CLLocation?) -> Unit = {}

    @ObjCSignatureOverride
    override fun locationManager(manager: CLLocationManager, didUpdateLocations: List<*>) =
        onResult(didUpdateLocations.lastOrNull() as? CLLocation)

    @ObjCSignatureOverride
    override fun locationManager(manager: CLLocationManager, didFailWithError: NSError) = onResult(null)
}

@Composable
internal actual fun rememberLocationPermission(onAnswer: (Boolean) -> Unit): () -> Unit {
    val question = remember { PermissionQuestion() }
    SideEffect { question.onAnswer = onAnswer }
    return question::ask
}

private class PermissionQuestion : NSObject(), CLLocationManagerDelegateProtocol {
    var onAnswer: (Boolean) -> Unit = {}
    private var asking = false
    private val manager = CLLocationManager().also { it.delegate = this }

    fun ask() {
        // The system asks only once; after that only the Settings app can change the answer.
        if (manager.authorizationStatus != kCLAuthorizationStatusNotDetermined) { onAnswer(manager.isAllowed()); return }
        asking = true
        manager.requestWhenInUseAuthorization()
    }

    /** Also called once when the manager is created, before anybody asked. */
    override fun locationManagerDidChangeAuthorization(manager: CLLocationManager) {
        if (!asking || manager.authorizationStatus == kCLAuthorizationStatusNotDetermined) return
        asking = false
        onAnswer(manager.isAllowed())
    }
}
