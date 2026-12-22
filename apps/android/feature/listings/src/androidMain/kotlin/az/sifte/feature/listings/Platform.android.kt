package az.sifte.feature.listings

import android.app.Activity
import android.content.ActivityNotFoundException
import android.content.Context
import android.content.Intent
import android.speech.RecognizerIntent
import androidx.activity.compose.rememberLauncherForActivityResult
import androidx.activity.result.contract.ActivityResultContracts
import androidx.compose.runtime.Composable
import androidx.compose.runtime.remember
import androidx.compose.ui.platform.LocalContext
import androidx.datastore.core.DataStore
import androidx.datastore.preferences.core.Preferences
import androidx.datastore.preferences.preferencesDataStore
import org.koin.android.ext.koin.androidContext
import org.koin.core.scope.Scope

private val Context.searchStore by preferencesDataStore(name = "search")

internal actual fun Scope.searchStore(): DataStore<Preferences> = androidContext().searchStore

@Composable
internal actual fun rememberVoiceSearch(language: String, prompt: String, onText: (String) -> Unit): (() -> Unit)? {
    val context = LocalContext.current
    val speechIntent = remember { Intent(RecognizerIntent.ACTION_RECOGNIZE_SPEECH) }
    val canListen = remember { speechIntent.resolveActivity(context.packageManager) != null }
    val voice = rememberLauncherForActivityResult(ActivityResultContracts.StartActivityForResult()) { result ->
        val spoken = result.data?.getStringArrayListExtra(RecognizerIntent.EXTRA_RESULTS)?.firstOrNull()
        if (result.resultCode == Activity.RESULT_OK && !spoken.isNullOrBlank()) onText(spoken)
    }
    if (!canListen) return null
    return {
        val intent = Intent(speechIntent)
            .putExtra(RecognizerIntent.EXTRA_LANGUAGE_MODEL, RecognizerIntent.LANGUAGE_MODEL_FREE_FORM)
            .putExtra(RecognizerIntent.EXTRA_LANGUAGE, language)
            .putExtra(RecognizerIntent.EXTRA_LANGUAGE_PREFERENCE, language)
            .putExtra(RecognizerIntent.EXTRA_PROMPT, prompt)
            .putExtra(RecognizerIntent.EXTRA_MAX_RESULTS, 1)
        try {
            voice.launch(intent)
        } catch (_: ActivityNotFoundException) {
            // The recognizer went away since the check; nothing to do.
        }
    }
}
