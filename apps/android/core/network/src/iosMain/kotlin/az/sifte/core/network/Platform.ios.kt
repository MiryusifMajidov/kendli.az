package az.sifte.core.network

import androidx.datastore.preferences.core.PreferenceDataStoreFactory
import io.ktor.client.engine.HttpClientEngine
import io.ktor.client.engine.darwin.Darwin
import kotlinx.cinterop.ExperimentalForeignApi
import okio.Path.Companion.toPath
import org.koin.core.module.Module
import org.koin.dsl.module
import platform.Foundation.NSApplicationSupportDirectory
import platform.Foundation.NSFileManager
import platform.Foundation.NSUserDomainMask

internal actual val platformModule: Module = module {
    single<TokenStore> { KeychainTokenStore() }
    single { AppPrefs(PreferenceDataStoreFactory.createWithPath { "${supportDirectory()}/prefs.preferences_pb".toPath() }) }
}

internal actual fun platformEngine(): HttpClientEngine = Darwin.create()

@OptIn(ExperimentalForeignApi::class)
/** Application Support, where the app keeps files the user does not see. */
fun supportDirectory(): String = requireNotNull(
    NSFileManager.defaultManager.URLForDirectory(
        directory = NSApplicationSupportDirectory,
        inDomain = NSUserDomainMask,
        appropriateForURL = null,
        create = true,
        error = null,
    )?.path,
)
