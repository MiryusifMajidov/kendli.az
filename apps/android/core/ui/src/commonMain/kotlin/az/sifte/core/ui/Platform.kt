package az.sifte.core.ui

import androidx.compose.runtime.Composable
import androidx.compose.ui.platform.ClipEntry
import androidx.compose.ui.text.intl.Locale
import androidx.compose.ui.window.DialogProperties
import kotlin.time.Clock

/** Things only the operating system can do. Each returns false when the device has no app for it. */
interface PlatformActions {
    fun dial(phone: String): Boolean
    /** A web page or an app link such as WhatsApp. */
    fun openUrl(url: String): Boolean
    /** Opens the system share sheet; [title] is shown where the platform supports it. */
    fun shareText(text: String, title: String): Boolean
}

@Composable
expect fun rememberPlatformActions(): PlatformActions

/** Whether Modifier.blur works here (Android 12+, iOS). */
expect val canBlur: Boolean

/** The user switched animations off in the system settings. */
@Composable
expect fun rememberReduceMotion(): Boolean

/** A dialog that covers the whole screen, status bar included. */
expect fun fullScreenDialog(): DialogProperties

/** Text of a clipboard entry, or null when it holds something else. */
expect fun ClipEntry.plainText(): String?

/** The language the user reads: Russian when the app runs in Russian, Azerbaijani otherwise. */
fun appLanguage(language: String = Locale.current.language): String = if (language == "ru") "ru" else "az"

fun nowMillis(): Long = Clock.System.now().toEpochMilliseconds()
