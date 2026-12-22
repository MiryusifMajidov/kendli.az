package az.sifte.feature.profile

import androidx.compose.runtime.Composable

/**
 * Switches the app to "az" or "ru". Returns false when the app cannot do it itself and has opened the
 * system's settings page instead (iPhone).
 */
internal expect fun changeAppLanguage(language: String): Boolean

/** Whether [changeAppLanguage] takes effect at once. */
internal expect val changesLanguageInApp: Boolean

/** "1.0.0", or "—" when unknown. */
@Composable
internal expect fun appVersion(): String
