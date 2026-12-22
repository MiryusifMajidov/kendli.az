package az.sifte.feature.listings

import androidx.datastore.core.DataStore
import androidx.datastore.preferences.core.Preferences
import org.koin.core.scope.Scope
import androidx.datastore.preferences.core.edit
import androidx.datastore.preferences.core.stringPreferencesKey
import kotlinx.coroutines.flow.Flow
import kotlinx.coroutines.flow.map
import kotlinx.serialization.builtins.ListSerializer
import kotlinx.serialization.builtins.serializer
import kotlinx.serialization.json.Json

/** The last searches typed on this phone (newest first, at most [RECENT_MAX]). Never sent to the server. */
interface RecentSearches {
    val items: Flow<List<String>>
    suspend fun add(query: String)
    suspend fun remove(query: String)
    suspend fun clear()
}

/** This feature's own store; it lives in a different place on each platform. */
internal expect fun Scope.searchStore(): DataStore<Preferences>

private val RECENT = stringPreferencesKey("recent")
private val listSerializer = ListSerializer(String.serializer())

/** [RecentSearches] in a DataStore of this feature, as one JSON array. */
class DataStoreRecentSearches(private val store: DataStore<Preferences>) : RecentSearches {
    override val items: Flow<List<String>> = store.data.map { decode(it[RECENT]) }

    override suspend fun add(query: String) = update { addRecent(it, query) }

    override suspend fun remove(query: String) = update { removeRecent(it, query) }

    override suspend fun clear() {
        store.edit { it.remove(RECENT) }
    }

    private suspend fun update(change: (List<String>) -> List<String>) {
        store.edit { prefs -> prefs[RECENT] = Json.encodeToString(listSerializer, change(decode(prefs[RECENT]))) }
    }

    private fun decode(raw: String?): List<String> =
        raw?.let { runCatching { Json.decodeFromString(listSerializer, it) }.getOrNull() }.orEmpty().take(RECENT_MAX)
}
