package az.sifte.core.ui

import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.lifecycle.compose.collectAsStateWithLifecycle
import az.sifte.core.network.AppConfig
import az.sifte.core.network.ClientConfig
import kotlinx.coroutines.CancellationException
import org.koin.compose.koinInject

/** What the server offers. Until it has answered (or while offline) nothing extra is offered; each screen that opens asks again. */
@Composable
fun clientConfig(): ClientConfig {
    val appConfig: AppConfig = koinInject()
    val config by appConfig.config.collectAsStateWithLifecycle()
    LaunchedEffect(Unit) {
        try {
            appConfig.load()
        } catch (e: CancellationException) {
            throw e
        } catch (_: Exception) {
            // The defaults stay.
        }
    }
    return config ?: ClientConfig()
}
