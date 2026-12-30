package az.sifte.app

import android.content.Intent
import android.graphics.Color
import android.os.Bundle
import androidx.activity.SystemBarStyle
import androidx.activity.compose.setContent
import androidx.activity.enableEdgeToEdge
import androidx.appcompat.app.AppCompatActivity
import androidx.compose.runtime.getValue
import androidx.core.splashscreen.SplashScreen.Companion.installSplashScreen
import androidx.lifecycle.Lifecycle
import androidx.lifecycle.compose.collectAsStateWithLifecycle
import androidx.lifecycle.lifecycleScope
import androidx.lifecycle.repeatOnLifecycle
import az.sifte.core.designsystem.SifteTheme
import az.sifte.core.network.AppPrefs
import az.sifte.core.network.AppUpdates
import az.sifte.core.network.SessionManager
import az.sifte.core.ui.UpdateGate
import az.sifte.feature.auth.forgetGoogleAccount
import az.sifte.feature.auth.onEachSignOut
import java.util.Locale
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.launch
import org.koin.android.ext.android.inject

/** AppCompatActivity so the per-app language (AppCompatDelegate.setApplicationLocales) works on every Android version. */
class MainActivity : AppCompatActivity() {
    private val session: SessionManager by inject()
    private val prefs: AppPrefs by inject()
    private val push: Push by inject()
    private val updates: AppUpdates by inject()
    /** The screen a link or a notification asks for, until the app has opened it. */
    private val requested = MutableStateFlow<Any?>(null)

    override fun onCreate(savedInstanceState: Bundle?) {
        val splash = installSplashScreen()
        super.onCreate(savedInstanceState)
        // The feed, the first screen, is black.
        styleSystemBars(dark = true)
        // Shared screens read the process language. Before Android 13 the in-app choice only reaches this activity.
        Locale.setDefault(resources.configuration.locales[0])
        splash.setKeepOnScreenCondition { session.signedIn.value == null || updates.state.value == null }
        lifecycleScope.launch { session.restore() }
        lifecycleScope.launch { session.onEachSignOut { forgetGoogleAccount(applicationContext) } }
        // Named in the app's language, which may have just changed.
        createPushChannels(this)
        lifecycleScope.launch { repeatOnLifecycle(Lifecycle.State.STARTED) { push.sync() } }
        // Recreated after opening the link, or brought back from the recent apps: the user has moved on since.
        val notOpened = savedInstanceState?.getBoolean(KEY_NOT_OPENED) ?: (intent.flags and Intent.FLAG_ACTIVITY_LAUNCHED_FROM_HISTORY == 0)
        if (notOpened) requested.value = intent.route()
        setContent {
            val fontScale by prefs.fontScale.collectAsStateWithLifecycle(initialValue = 1f)
            val route by requested.collectAsStateWithLifecycle()
            SifteTheme(fontScale = fontScale) {
                // Back leaves the app without closing it: an unfinished listing waits behind the update screen.
                UpdateGate(onBack = { moveTaskToBack(true) }, onDarkScreen = ::styleSystemBars) {
                    SifteApp(requested = route, onOpened = { requested.value = null }, onDarkScreen = ::styleSystemBars)
                }
            }
        }
    }

    /** The system can recreate the activity (rotation, language) before the first screen is there. */
    override fun onSaveInstanceState(outState: Bundle) {
        super.onSaveInstanceState(outState)
        outState.putBoolean(KEY_NOT_OPENED, requested.value != null)
    }

    override fun onNewIntent(intent: Intent) {
        super.onNewIntent(intent)
        setIntent(intent)
        intent.route()?.let { requested.value = it }
    }

    /** The clock and the buttons follow the screen, not the phone's dark mode: the app itself is always light. */
    private fun styleSystemBars(dark: Boolean) = enableEdgeToEdge(
        statusBarStyle = SystemBarStyle.auto(Color.TRANSPARENT, Color.TRANSPARENT) { dark },
        navigationBarStyle = SystemBarStyle.auto(NAV_LIGHT, NAV_DARK) { dark },
    )

    private companion object {
        const val KEY_NOT_OPENED = "link_not_opened"
        // The defaults of enableEdgeToEdge, for phones where the buttons need a background.
        val NAV_LIGHT = Color.argb(0xe6, 0xFF, 0xFF, 0xFF)
        val NAV_DARK = Color.argb(0x80, 0x1b, 0x1b, 0x1b)
    }
}
