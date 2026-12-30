package az.sifte.core.network

import androidx.datastore.core.DataStore
import androidx.datastore.preferences.core.Preferences
import androidx.datastore.preferences.core.booleanPreferencesKey
import androidx.datastore.preferences.core.edit
import androidx.datastore.preferences.core.floatPreferencesKey
import androidx.datastore.preferences.core.longPreferencesKey
import androidx.datastore.preferences.core.stringPreferencesKey
import kotlinx.coroutines.flow.Flow
import kotlinx.coroutines.flow.first
import kotlinx.coroutines.flow.map

private val PLOT_HINT_SEEN = booleanPreferencesKey("plot_hint_seen")
private val FONT_SCALE = floatPreferencesKey("font_scale")
private val NOTED_BUILD = longPreferencesKey("update_noted_build")
private val POST_DRAFT = stringPreferencesKey("post_draft")
private fun updateRuleKey(platform: String) = stringPreferencesKey("update_rule_$platform")

/** Device-local settings. Text size: 1.0 Adi, 1.15 Böyük, 1.3 Çox böyük (applied on top of the system setting). */
class AppPrefs(private val store: DataStore<Preferences>) {
    val fontScale: Flow<Float> = store.data.map { it[FONT_SCALE] ?: 1f }
    suspend fun setFontScale(scale: Float) { store.edit { it[FONT_SCALE] = scale.coerceIn(1f, 1.3f) } }

    /** The one-time "how to draw your land" hint on the post wizard's map. */
    val plotHintSeen: Flow<Boolean> = store.data.map { it[PLOT_HINT_SEEN] ?: false }
    suspend fun setPlotHintSeen() { store.edit { it[PLOT_HINT_SEEN] = true } }

    /** The server's last word on app versions, for starting offline. */
    internal suspend fun updateRule(platform: String): AppVersionRule? =
        store.data.first()[updateRuleKey(platform)]?.let { SifteJson.decodeFromString<AppVersionRule>(it) }
    internal suspend fun setUpdateRule(platform: String, rule: AppVersionRule?) {
        store.edit { if (rule == null) it.remove(updateRuleKey(platform)) else it[updateRuleKey(platform)] = SifteJson.encodeToString(rule) }
    }

    /** An unfinished listing that waits for the app to be updated: installing a version ends everything kept in memory. */
    suspend fun postDraft(): String? = store.data.first()[POST_DRAFT]
    suspend fun setPostDraft(json: String?) { store.edit { if (json == null) it.remove(POST_DRAFT) else it[POST_DRAFT] = json } }

    /** The newest version the user has already been told about. */
    internal suspend fun notedBuild(): Long = store.data.first()[NOTED_BUILD] ?: 0
    internal suspend fun setNotedBuild(build: Long) { store.edit { it[NOTED_BUILD] = build } }
}
