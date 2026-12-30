package az.sifte.core.network

import androidx.datastore.core.DataStore
import androidx.datastore.preferences.core.Preferences
import androidx.datastore.preferences.core.emptyPreferences
import io.ktor.client.engine.mock.MockEngine
import io.ktor.client.engine.mock.respond
import io.ktor.http.HttpHeaders
import io.ktor.http.HttpStatusCode
import io.ktor.http.headersOf
import java.io.IOException
import kotlinx.coroutines.ExperimentalCoroutinesApi
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.first
import kotlinx.coroutines.flow.onEach
import kotlinx.coroutines.launch
import kotlinx.coroutines.test.TestScope
import kotlinx.coroutines.test.UnconfinedTestDispatcher
import kotlinx.coroutines.test.runTest
import kotlinx.coroutines.yield
import org.junit.Assert.assertEquals
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Test

private const val STORE = "https://play.google.com/store/apps/details?id=az.sifte.app"

@OptIn(ExperimentalCoroutinesApi::class)
class AppUpdatesTest {
    private object NoTokens : TokenStore {
        override suspend fun read(): Tokens? = null
        override suspend fun write(tokens: Tokens?) = Unit
    }

    /** What stays on the phone between two starts of the app. */
    private class Phone : DataStore<Preferences> {
        var broken = false
        private val stored = MutableStateFlow(emptyPreferences())
        override val data = stored.onEach { if (broken) throw IOException("disk") }
        override suspend fun updateData(transform: suspend (t: Preferences) -> Preferences): Preferences {
            if (broken) throw IOException("disk")
            return transform(stored.value).also { stored.value = it }
        }
    }

    private val phone = Phone()
    private var requests = 0
    /** null: no network. */
    private var answer: String? = null

    private fun apps(rule: String, platform: String = "android") = """{"login":{"googleClientId":"g"},"apps":{"$platform":$rule}}"""

    /** One start of the app with [build] installed. */
    private suspend fun TestScope.start(build: Long? = 2, platform: String = "android"): AppUpdates {
        val app = ClientApp(platform, build)
        val config = AppConfig(
            SifteHttp("http://test/api", SessionManager(NoTokens), app, MockEngine {
                requests++
                respond(answer ?: throw IOException("offline"), HttpStatusCode.OK, headersOf(HttpHeaders.ContentType, "application/json"))
            }),
        )
        val updates = AppUpdates(config, AppPrefs(phone), app)
        backgroundScope.launch(UnconfinedTestDispatcher(testScheduler)) { updates.watch() }
        updates.state.first { it != null }
        updates.settle()
        return updates
    }

    private suspend fun AppUpdates.settle() { refresh(); yield() }

    @Test fun `a build below the minimum is blocked until the server says otherwise`() = runTest {
        answer = apps("""{"minBuild":3,"latestBuild":4,"message":{"az":"Yenilə","ru":"Обнови"},"storeUrl":"$STORE"}""")
        val updates = start()
        assertEquals(AppUpdate.Required(UpdateMessage("Yenilə", "Обнови"), STORE), updates.state.value)
        answer = null
        updates.settle()
        assertTrue(updates.state.value is AppUpdate.Required)
        answer = apps("""{"minBuild":2,"latestBuild":null,"message":null,"storeUrl":"$STORE"}""")
        updates.settle()
        assertEquals(AppUpdate.None, updates.state.value)
    }

    @Test fun `coming back to the app finds a new minimum`() = runTest {
        answer = apps("""{"minBuild":null,"latestBuild":null,"message":null,"storeUrl":"$STORE"}""")
        val updates = start()
        assertEquals(AppUpdate.None, updates.state.value)
        answer = apps("""{"minBuild":3,"latestBuild":3,"message":null,"storeUrl":"$STORE"}""")
        updates.settle()
        assertEquals(AppUpdate.Required(null, STORE), updates.state.value)
        assertEquals(2, requests)
    }

    @Test fun `the minimum itself is allowed`() = runTest {
        answer = apps("""{"minBuild":2,"latestBuild":2,"message":null,"storeUrl":"$STORE"}""")
        assertEquals(AppUpdate.None, start().state.value)
    }

    @Test fun `an unknown own build is never blocked`() = runTest {
        answer = apps("""{"minBuild":3,"latestBuild":3,"message":null,"storeUrl":"$STORE"}""")
        assertEquals(AppUpdate.None, start(build = null).state.value)
    }

    @Test fun `nothing changes without a usable answer`() = runTest {
        val unusable = listOf(
            null,
            "<html>Wi-Fi</html>",
            """{"login":{}}""",
            """{"login":{},"apps":null}""",
            """{"login":{},"apps":[1]}""",
            """{"login":{},"apps":{"android":"3"}}""",
            apps("""{"minBuild":3,"latestBuild":3}""", platform = "ios"),
            apps("""{"minBuild":"3","latestBuild":"soon"}"""),
            apps("""{"minBuild":2.5,"latestBuild":-3}"""),
            apps("""{"minBuild":{"a":1},"latestBuild":true}"""),
        )
        for (body in unusable) {
            answer = body
            assertEquals("$body", AppUpdate.None, start().state.value)
        }
    }

    @Test fun `a mistake in apps does not cost the sign-in options`() = runTest {
        val config = SifteJson.decodeFromString<ClientConfig>("""{"login":{"googleClientId":"g"},"apps":{"android":[{"minBuild":"x"}]}}""")
        assertEquals("g", config.login.googleClientId)
    }

    @Test fun `offline the last rule still counts, until the app is updated`() = runTest {
        answer = apps("""{"minBuild":3,"latestBuild":3,"message":null,"storeUrl":"$STORE"}""")
        start()
        answer = null
        assertEquals(AppUpdate.Required(null, STORE), start().state.value)
        assertEquals(AppUpdate.None, start(platform = "ios").state.value)
        assertEquals(AppUpdate.None, start(build = null).state.value)
        assertEquals(AppUpdate.None, start(build = 3).state.value)
    }

    @Test fun `an answer without a rule forgets the kept one`() = runTest {
        answer = apps("""{"minBuild":3}""")
        start()
        answer = """{"login":{}}"""
        assertEquals(AppUpdate.None, start().state.value)
        answer = null
        assertEquals(AppUpdate.None, start().state.value)
    }

    @Test fun `a phone that cannot store anything works on`() = runTest {
        phone.broken = true
        assertEquals(AppUpdate.None, start().state.value)
        answer = apps("""{"minBuild":3}""")
        assertTrue(start().state.value is AppUpdate.Required)
    }

    @Test fun `the note comes once per version and stays until answered`() = runTest {
        answer = apps("""{"minBuild":1,"latestBuild":3,"message":null,"storeUrl":"$STORE"}""")
        val updates = start()
        assertEquals(AppUpdate.Suggested(3, STORE), updates.state.value)
        updates.noteShown(3)
        answer = apps("""{"minBuild":2,"latestBuild":3,"message":null,"storeUrl":"$STORE"}""")
        updates.settle()
        assertEquals(AppUpdate.Suggested(3, STORE), updates.state.value)
        updates.closeNote()
        assertEquals(AppUpdate.None, updates.state.value)
        answer = apps("""{"minBuild":1,"latestBuild":3,"message":null,"storeUrl":"$STORE"}""")
        updates.settle()
        assertEquals(AppUpdate.None, updates.state.value)
        assertEquals(AppUpdate.None, start().state.value)
        answer = apps("""{"minBuild":1,"latestBuild":4,"message":null,"storeUrl":"$STORE"}""")
        assertEquals(AppUpdate.Suggested(4, STORE), start().state.value)
    }

    @Test fun `the note waits for the server`() = runTest {
        answer = apps("""{"latestBuild":3}""")
        start()
        answer = null
        assertEquals(AppUpdate.None, start().state.value)
    }

    @Test fun `a message needs both languages`() {
        fun message(json: String) = SifteJson.parseToJsonElement("""{"android":{"message":$json}}""").ruleFor("android")?.message
        assertEquals(UpdateMessage("a", "b"), message("""{"az":" a ","ru":"b"}"""))
        assertNull(message("""{"az":"a","ru":" "}"""))
        assertNull(message("""{"az":"a"}"""))
        assertNull(message("null"))
    }

    @Test fun `the store opens in its app first`() {
        assertEquals(listOf("market://details?id=az.sifte.app", STORE), storeLinks("android", STORE))
        assertEquals(storeLinks("android", STORE), storeLinks("android", null))
        assertEquals(storeLinks("android", STORE), storeLinks("android", "javascript:alert(1)"))
        assertEquals(listOf("https://apps.apple.com/app/id6850894694"), storeLinks("ios", ""))
    }
}
