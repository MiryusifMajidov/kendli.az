package az.sifte.feature.listings

import androidx.compose.runtime.Composable

/**
 * Starts the system's speech recognizer and hands what was said to [onText]; null when the phone has none.
 * On iPhone it is always null: the keyboard has its own dictation key.
 */
@Composable
internal expect fun rememberVoiceSearch(language: String, prompt: String, onText: (String) -> Unit): (() -> Unit)?
