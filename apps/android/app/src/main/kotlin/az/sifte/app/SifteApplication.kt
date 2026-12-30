package az.sifte.app

import android.app.Application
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
import coil3.PlatformContext
import coil3.SingletonImageLoader
import coil3.map.Mapper
import coil3.network.ktor3.KtorNetworkFetcherFactory
import coil3.request.Options
import coil3.request.crossfade
import coil3.toUri
import org.koin.android.ext.koin.androidContext
import org.koin.core.context.startKoin
import org.koin.java.KoinJavaComponent.get

/** Composition root: Koin graph and the image loader that resolves the API's relative media paths. */
class SifteApplication : Application(), SingletonImageLoader.Factory {
    override fun onCreate() {
        super.onCreate()
        startKoin {
            androidContext(this@SifteApplication)
            modules(
                networkModule(BuildConfig.API_URL, ClientApp(ClientApp.ANDROID, BuildConfig.CLIENT_BUILD)), uiModule,
                feedModule, listingsModule, detailModule, authModule, postModule, inboxModule, profileModule, pushModule,
            )
        }
        get<Push>(Push::class.java).start()
    }

    override fun newImageLoader(context: PlatformContext): ImageLoader {
        val origin = get<SifteHttp>(SifteHttp::class.java).origin()
        return ImageLoader.Builder(context)
            .components {
                add(KtorNetworkFetcherFactory())
                // "/media/sifte-media/…" → "http(s)://host/media/sifte-media/…"
                add(Mapper<String, coil3.Uri> { data: String, _: Options -> if (data.startsWith("/")) "$origin$data".toUri() else null })
            }
            .crossfade(true)
            .build()
    }
}
