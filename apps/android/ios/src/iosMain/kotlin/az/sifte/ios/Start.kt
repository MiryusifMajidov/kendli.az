package az.sifte.ios

import az.sifte.core.network.ClientApp
import az.sifte.core.network.SifteHttp
import az.sifte.core.network.networkModule
import az.sifte.core.network.origin
import az.sifte.core.ui.uiModule
import az.sifte.feature.auth.authModule
import az.sifte.feature.detail.detailModule
import az.sifte.feature.feed.feedModule
import az.sifte.feature.inbox.inboxModule
import az.sifte.feature.listings.listingsModule
import az.sifte.feature.post.postModule
import az.sifte.feature.profile.profileModule
import coil3.ImageLoader
import coil3.SingletonImageLoader
import coil3.map.Mapper
import coil3.network.ktor3.KtorNetworkFetcherFactory
import coil3.request.Options
import coil3.request.crossfade
import coil3.toUri
import kotlin.experimental.ExperimentalNativeApi
import org.koin.core.context.startKoin
import platform.Foundation.NSBundle
import platform.Foundation.NSUserDefaults

/** CFBundleVersion. Debug builds can pretend to be another build: `simctl launch … az.sifte.app -fakeBuild 1`. */
@OptIn(ExperimentalNativeApi::class)
private fun installedBuild(): Long? {
    val fake = if (Platform.isDebugBinary) NSUserDefaults.standardUserDefaults.stringForKey("fakeBuild") else null
    return (fake ?: NSBundle.mainBundle.objectForInfoDictionaryKey("CFBundleVersion") as? String)?.toLongOrNull()?.takeIf { it > 0 }
}

/** Called once from Swift before the first screen: the Koin graph and the image loader. */
fun startSifte(apiUrl: String) {
    val koin = startKoin { 
        modules(
            networkModule(apiUrl, ClientApp(ClientApp.IOS, installedBuild())), uiModule,
            feedModule, listingsModule, detailModule, authModule, postModule, inboxModule, profileModule,
        )
    }.koin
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
