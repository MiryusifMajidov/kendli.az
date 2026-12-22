package az.sifte.core.network

import androidx.datastore.core.DataStore
import androidx.datastore.preferences.core.Preferences
import androidx.datastore.preferences.core.edit
import androidx.datastore.preferences.core.floatPreferencesKey
import kotlinx.coroutines.flow.Flow
import kotlinx.coroutines.flow.map

private val FONT_SCALE = floatPreferencesKey("font_scale")

/** Device-local settings. Text size: 1.0 Adi, 1.15 Böyük, 1.3 Çox böyük (applied on top of the system setting). */
class AppPrefs(private val store: DataStore<Preferences>) {
    val fontScale: Flow<Float> = store.data.map { it[FONT_SCALE] ?: 1f }
    suspend fun setFontScale(scale: Float) { store.edit { it[FONT_SCALE] = scale.coerceIn(1f, 1.3f) } }
}
