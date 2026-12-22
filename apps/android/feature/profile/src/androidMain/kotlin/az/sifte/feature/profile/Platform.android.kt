package az.sifte.feature.profile

import android.content.Context
import android.content.pm.PackageManager
import android.os.Build
import androidx.appcompat.app.AppCompatDelegate
import androidx.compose.runtime.Composable
import androidx.compose.runtime.remember
import androidx.compose.ui.platform.LocalContext
import androidx.core.os.LocaleListCompat

internal actual fun changeAppLanguage(language: String): Boolean {
    AppCompatDelegate.setApplicationLocales(LocaleListCompat.forLanguageTags(language))
    return true
}

internal actual val changesLanguageInApp: Boolean = true

@Composable
internal actual fun appVersion(): String {
    val context = LocalContext.current
    return remember(context) { versionName(context) }
}

private fun versionName(context: Context): String = runCatching {
    val info = if (Build.VERSION.SDK_INT >= 33) {
        context.packageManager.getPackageInfo(context.packageName, PackageManager.PackageInfoFlags.of(0))
    } else {
        @Suppress("DEPRECATION")
        context.packageManager.getPackageInfo(context.packageName, 0)
    }
    info.versionName
}.getOrNull() ?: "—"
