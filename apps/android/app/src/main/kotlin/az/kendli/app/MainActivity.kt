package az.kendli.app

import android.os.Bundle
import androidx.activity.compose.setContent
import androidx.activity.enableEdgeToEdge
import androidx.appcompat.app.AppCompatActivity
import androidx.compose.runtime.getValue
import androidx.core.splashscreen.SplashScreen.Companion.installSplashScreen
import androidx.lifecycle.compose.collectAsStateWithLifecycle
import androidx.lifecycle.lifecycleScope
import az.kendli.core.designsystem.KendliTheme
import az.kendli.core.network.AppPrefs
import az.kendli.core.network.SessionManager
import kotlinx.coroutines.launch
import org.koin.android.ext.android.inject

/** AppCompatActivity so the per-app language (AppCompatDelegate.setApplicationLocales) works on every Android version. */
class MainActivity : AppCompatActivity() {
    private val session: SessionManager by inject()
    private val prefs: AppPrefs by inject()

    override fun onCreate(savedInstanceState: Bundle?) {
        val splash = installSplashScreen()
        super.onCreate(savedInstanceState)
        splash.setKeepOnScreenCondition { session.signedIn.value == null }
        lifecycleScope.launch { session.restore() }
        enableEdgeToEdge()
        setContent {
            val fontScale by prefs.fontScale.collectAsStateWithLifecycle(initialValue = 1f)
            KendliTheme(fontScale = fontScale) { KendliApp() }
        }
    }
}
