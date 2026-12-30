package az.sifte.ios

import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.ui.window.ComposeUIViewController
import androidx.lifecycle.compose.collectAsStateWithLifecycle
import az.sifte.core.designsystem.SifteTheme
import az.sifte.core.network.AppPrefs
import az.sifte.core.network.SessionManager
import az.sifte.core.ui.UpdateGate
import org.koin.compose.koinInject
import platform.UIKit.UIViewController

/**
 * [onDarkScreen] tells Swift whether the status bar needs light icons. [openScreen] is only passed by debug builds,
 * to check and photograph one screen in the simulator (see [routeFor]).
 */
@Suppress("FunctionName", "unused") // Called from Swift.
fun MainViewController(openScreen: String?, onDarkScreen: (Boolean) -> Unit): UIViewController = ComposeUIViewController {
    val session: SessionManager = koinInject()
    val prefs: AppPrefs = koinInject()
    LaunchedEffect(session) { session.restore() }
    val fontScale by prefs.fontScale.collectAsStateWithLifecycle(initialValue = 1f)
    SifteTheme(fontScale = fontScale) {
        UpdateGate(onBack = {}, onDarkScreen = onDarkScreen) { IosApp(openScreen, onDarkScreen) }
    }
}
