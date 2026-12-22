package az.sifte.feature.profile

import androidx.compose.runtime.Composable
import platform.Foundation.NSBundle
import platform.Foundation.NSURL
import platform.UIKit.UIApplication
import platform.UIKit.UIApplicationOpenSettingsURLString

/** iOS keeps the language of each app on its page in Settings and restarts the app when it changes. */
internal actual fun changeAppLanguage(language: String): Boolean {
    NSURL.URLWithString(UIApplicationOpenSettingsURLString)?.let {
        UIApplication.sharedApplication.openURL(it, options = emptyMap<Any?, Any>(), completionHandler = null)
    }
    return false
}

internal actual val changesLanguageInApp: Boolean = false

@Composable
internal actual fun appVersion(): String =
    NSBundle.mainBundle.objectForInfoDictionaryKey("CFBundleShortVersionString") as? String ?: "—"
