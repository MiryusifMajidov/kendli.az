package az.sifte.core.ui

import androidx.compose.runtime.Composable
import androidx.compose.ui.platform.ClipEntry
import kotlin.time.Clock

/** Things only the operating system can do. Each returns false when the device has no app for it. */
interface PlatformActions {
    fun dial(phone: String): Boolean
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

/** Text of a clipboard entry, or null when it holds something else. */
expect fun ClipEntry.plainText(): String?

fun nowMillis(): Long = Clock.System.now().toEpochMilliseconds()
