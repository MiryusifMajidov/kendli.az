package az.sifte.ios

import az.sifte.core.network.SifteHttp
import az.sifte.core.network.networkModule
import az.sifte.core.network.origin
import az.sifte.core.ui.uiModule
import az.sifte.feature.auth.authModule
import az.sifte.feature.feed.feedModule
import coil3.ImageLoader
import coil3.SingletonImageLoader
import coil3.map.Mapper
import coil3.network.ktor3.KtorNetworkFetcherFactory
import coil3.request.Options
import coil3.request.crossfade
import coil3.toUri
import org.koin.core.context.startKoin

/** Called once from Swift before the first screen: the Koin graph and the image loader. */
fun startSifte(apiUrl: String) {
    val koin = startKoin { modules(networkModule(apiUrl), uiModule, feedModule, authModule) }.koin
    val origin = koin.get<SifteHttp>().origin()
    SingletonImageLoader.setSafe { context ->
        ImageLoader.Builder(context)
            .components {
                add(KtorNetworkFetcherFactory())
                // "/media/sifte-media/…" → "https://host/media/sifte-media/…"
                add(Mapper<String, coil3.Uri> { data: String, _: Options -> if (data.startsWith("/")) "$origin$data".toUri() else null })
            }
            .crossfade(true)
            .build()
    }
}
