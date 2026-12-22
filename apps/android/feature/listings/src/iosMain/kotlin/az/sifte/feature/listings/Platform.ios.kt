package az.sifte.feature.listings

import androidx.compose.runtime.Composable
import androidx.datastore.core.DataStore
import androidx.datastore.preferences.core.PreferenceDataStoreFactory
import androidx.datastore.preferences.core.Preferences
import az.sifte.core.network.supportDirectory
import okio.Path.Companion.toPath
import org.koin.core.scope.Scope

internal actual fun Scope.searchStore(): DataStore<Preferences> =
    PreferenceDataStoreFactory.createWithPath { "${supportDirectory()}/search.preferences_pb".toPath() }

@Composable
internal actual fun rememberVoiceSearch(language: String, prompt: String, onText: (String) -> Unit): (() -> Unit)? = null
