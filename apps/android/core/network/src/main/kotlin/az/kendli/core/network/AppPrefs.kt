package az.kendli.core.network

import android.content.Context
import androidx.datastore.preferences.core.edit
import androidx.datastore.preferences.core.floatPreferencesKey
import androidx.datastore.preferences.preferencesDataStore
import kotlinx.coroutines.flow.Flow
import kotlinx.coroutines.flow.map

private val Context.prefsStore by preferencesDataStore(name = "prefs")
private val FONT_SCALE = floatPreferencesKey("font_scale")

/** Device-local settings. Text size: 1.0 Adi, 1.15 Böyük, 1.3 Çox böyük (applied on top of the system setting). */
class AppPrefs(private val context: Context) {
    val fontScale: Flow<Float> = context.prefsStore.data.map { it[FONT_SCALE] ?: 1f }
    suspend fun setFontScale(scale: Float) { context.prefsStore.edit { it[FONT_SCALE] = scale.coerceIn(1f, 1.3f) } }
}
