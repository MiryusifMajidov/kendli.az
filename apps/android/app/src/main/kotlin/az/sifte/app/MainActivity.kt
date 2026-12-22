package az.sifte.app

import android.os.Bundle
import androidx.activity.compose.setContent
import androidx.activity.enableEdgeToEdge
import androidx.appcompat.app.AppCompatActivity
import androidx.compose.runtime.getValue
import androidx.core.splashscreen.SplashScreen.Companion.installSplashScreen
import androidx.lifecycle.compose.collectAsStateWithLifecycle
import androidx.lifecycle.lifecycleScope
import az.sifte.core.designsystem.SifteTheme
import az.sifte.core.network.AppPrefs
import az.sifte.core.network.SessionManager
import az.sifte.feature.auth.forgetGoogleAccount
import az.sifte.feature.auth.onEachSignOut
import java.util.Locale
import kotlinx.coroutines.launch
import org.koin.android.ext.android.inject

/** AppCompatActivity so the per-app language (AppCompatDelegate.setApplicationLocales) works on every Android version. */
class MainActivity : AppCompatActivity() {
    private val session: SessionManager by inject()
    private val prefs: AppPrefs by inject()

    override fun onCreate(savedInstanceState: Bundle?) {
        val splash = installSplashScreen()
        super.onCreate(savedInstanceState)
        // Shared screens read the process language. Before Android 13 the in-app choice only reaches this activity.
        Locale.setDefault(resources.configuration.locales[0])
        splash.setKeepOnScreenCondition { session.signedIn.value == null }
        lifecycleScope.launch { session.restore() }
        lifecycleScope.launch { session.onEachSignOut { forgetGoogleAccount(applicationContext) } }
        enableEdgeToEdge()
        setContent {
            val fontScale by prefs.fontScale.collectAsStateWithLifecycle(initialValue = 1f)
            SifteTheme(fontScale = fontScale) { SifteApp() }
        }
    }
}
