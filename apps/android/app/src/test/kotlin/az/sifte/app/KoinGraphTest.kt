package az.sifte.app

import android.content.Context
import androidx.datastore.core.DataStore
import androidx.lifecycle.SavedStateHandle
import az.sifte.core.network.ClientApp
import az.sifte.core.network.networkModule
import az.sifte.core.ui.uiModule
import az.sifte.feature.auth.authModule
import az.sifte.feature.detail.detailModule
import az.sifte.feature.feed.feedModule
import az.sifte.feature.inbox.inboxModule
import az.sifte.feature.listings.listingsModule
import az.sifte.feature.post.postModule
import az.sifte.feature.profile.profileModule
import org.junit.Test
import org.koin.core.annotation.KoinExperimentalAPI
import org.koin.dsl.module
import az.sifte.feature.listings.BrowseTab
import org.koin.test.verify.verify

/** Fails if any view model or service asks for something no module provides — a crash the compiler cannot see. */
@OptIn(KoinExperimentalAPI::class)
class KoinGraphTest {
    @Test
    fun graphIsComplete() {
        module {
            includes(
                networkModule("http://localhost/api", ClientApp(ClientApp.ANDROID, 2)), uiModule,
                feedModule, listingsModule, detailModule, authModule, postModule, inboxModule, profileModule, pushModule,
            )
        }.verify(extraTypes = listOf(Context::class, SavedStateHandle::class, String::class, BrowseTab::class, Function1::class, DataStore::class))
    }
}
