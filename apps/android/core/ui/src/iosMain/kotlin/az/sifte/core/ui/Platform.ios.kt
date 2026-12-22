package az.sifte.core.ui

import androidx.compose.runtime.Composable
import androidx.compose.runtime.remember
import androidx.compose.ui.ExperimentalComposeUiApi
import androidx.compose.ui.platform.ClipEntry
import androidx.compose.ui.window.DialogProperties
import kotlinx.cinterop.ExperimentalForeignApi
import platform.CoreGraphics.CGRectMake
import platform.Foundation.NSURL
import platform.UIKit.UIAccessibilityIsReduceMotionEnabled
import platform.UIKit.UIActivityViewController
import platform.UIKit.UIApplication
import platform.UIKit.UIViewController
import platform.UIKit.UIWindow
import platform.UIKit.UIWindowScene
import platform.UIKit.popoverPresentationController

/** The controller on top of everything, to present system sheets from. */
fun topViewController(): UIViewController? {
    val window = UIApplication.sharedApplication.connectedScenes
        .filterIsInstance<UIWindowScene>()
        .flatMap { it.windows.filterIsInstance<UIWindow>() }
        .firstOrNull { it.isKeyWindow() }
    var top = window?.rootViewController
    while (true) top = top?.presentedViewController ?: return top
}

private object IosActions : PlatformActions {
    override fun dial(phone: String): Boolean {
        val url = NSURL.URLWithString("tel:${phone.filter { it.isDigit() || it == '+' }}") ?: return false
        val app = UIApplication.sharedApplication
        if (!app.canOpenURL(url)) return false
        app.openURL(url, options = emptyMap<Any?, Any>(), completionHandler = null)
        return true
    }

    override fun openUrl(url: String): Boolean {
        val target = NSURL.URLWithString(url) ?: return false
        // https links always open; asking first would need every scheme listed in Info.plist.
        UIApplication.sharedApplication.openURL(target, options = emptyMap<Any?, Any>(), completionHandler = null)
        return true
    }

    @OptIn(ExperimentalForeignApi::class)
    override fun shareText(text: String, title: String): Boolean {
        val host = topViewController() ?: return false
        val sheet = UIActivityViewController(activityItems = listOf(text), applicationActivities = null)
        // On iPad the sheet is a popover and crashes without a place to point at.
        sheet.popoverPresentationController?.let {
            it.sourceView = host.view
            it.sourceRect = CGRectMake(0.0, 0.0, 1.0, 1.0)
        }
        host.presentViewController(sheet, animated = true, completion = null)
        return true
    }
}

@Composable
actual fun rememberPlatformActions(): PlatformActions = IosActions

actual val canBlur: Boolean = true

@Composable
actual fun rememberReduceMotion(): Boolean = remember { UIAccessibilityIsReduceMotionEnabled() }

@OptIn(ExperimentalComposeUiApi::class)
actual fun fullScreenDialog(): DialogProperties =
    DialogProperties(usePlatformDefaultWidth = false, usePlatformInsets = false)

@OptIn(ExperimentalComposeUiApi::class)
actual fun ClipEntry.plainText(): String? = getPlainText()
