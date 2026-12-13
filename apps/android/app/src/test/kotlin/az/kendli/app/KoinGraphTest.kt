package az.kendli.app

import android.content.Context
import androidx.lifecycle.SavedStateHandle
import az.kendli.core.network.networkModule
import az.kendli.core.ui.uiModule
import az.kendli.feature.auth.authModule
import az.kendli.feature.detail.detailModule
import az.kendli.feature.feed.feedModule
import az.kendli.feature.inbox.inboxModule
import az.kendli.feature.listings.listingsModule
import az.kendli.feature.post.postModule
import az.kendli.feature.profile.profileModule
import org.junit.Test
import org.koin.core.annotation.KoinExperimentalAPI
import org.koin.dsl.module
import az.kendli.feature.listings.BrowseTab
import org.koin.test.verify.verify

/** Fails if any view model or service asks for something no module provides — a crash the compiler cannot see. */
@OptIn(KoinExperimentalAPI::class)
class KoinGraphTest {
    @Test
    fun graphIsComplete() {
        module {
            includes(
                networkModule("http://localhost/api"), uiModule,
                feedModule, listingsModule, detailModule, authModule, postModule, inboxModule, profileModule,
            )
        }.verify(extraTypes = listOf(Context::class, SavedStateHandle::class, String::class, BrowseTab::class, Function1::class))
    }
}
