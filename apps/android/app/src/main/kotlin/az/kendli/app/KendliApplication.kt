package az.kendli.app

import android.app.Application
import az.kendli.core.network.KendliHttp
import az.kendli.core.network.networkModule
import az.kendli.core.network.origin
import az.kendli.core.ui.uiModule
import az.kendli.feature.auth.authModule
import az.kendli.feature.detail.detailModule
import az.kendli.feature.feed.feedModule
import az.kendli.feature.inbox.inboxModule
import az.kendli.feature.listings.listingsModule
import az.kendli.feature.post.postModule
import az.kendli.feature.profile.profileModule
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
class KendliApplication : Application(), SingletonImageLoader.Factory {
    override fun onCreate() {
        super.onCreate()
        startKoin {
            androidContext(this@KendliApplication)
            modules(
                networkModule(BuildConfig.API_URL), uiModule,
                feedModule, listingsModule, detailModule, authModule, postModule, inboxModule, profileModule,
            )
        }
    }

    override fun newImageLoader(context: PlatformContext): ImageLoader {
        val origin = get<KendliHttp>(KendliHttp::class.java).origin()
        return ImageLoader.Builder(context)
            .components {
                add(KtorNetworkFetcherFactory())
                // "/media/kendli-media/…" → "http(s)://host/media/kendli-media/…"
                add(Mapper<String, coil3.Uri> { data: String, _: Options -> if (data.startsWith("/")) "$origin$data".toUri() else null })
            }
            .crossfade(true)
            .build()
    }
}
