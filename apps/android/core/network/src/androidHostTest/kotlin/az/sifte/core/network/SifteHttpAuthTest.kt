package az.sifte.core.network

import io.ktor.client.request.post
import io.ktor.client.engine.mock.MockEngine
import io.ktor.client.engine.mock.MockRequestHandleScope
import io.ktor.client.engine.mock.respond
import io.ktor.client.request.HttpRequestData
import io.ktor.client.request.HttpResponseData
import io.ktor.client.request.get
import io.ktor.client.statement.bodyAsText
import io.ktor.http.HttpHeaders
import io.ktor.http.HttpStatusCode
import io.ktor.http.headersOf
import kotlinx.coroutines.async
import kotlinx.coroutines.awaitAll
import kotlinx.coroutines.cancelAndJoin
import kotlinx.coroutines.delay
import kotlinx.coroutines.launch
import kotlinx.coroutines.test.runTest
import kotlinx.coroutines.yield
import org.junit.Assert.assertEquals
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Test
import java.io.IOException

class SifteHttpAuthTest {
    private class MemoryStore(var tokens: Tokens?) : TokenStore {
        override suspend fun read() = tokens
        override suspend fun write(tokens: Tokens?) { this.tokens = tokens }
    }

    private val json = headersOf(HttpHeaders.ContentType, "application/json")
    private fun MockRequestHandleScope.ok(body: String) = respond(body, HttpStatusCode.OK, json)
    private fun MockRequestHandleScope.error(status: HttpStatusCode, code: String) = respond("""{"code":"$code"}""", status, json)
    private val HttpRequestData.bearer get() = headers[HttpHeaders.Authorization]?.removePrefix("Bearer ")
    private val HttpRequestData.isRefresh get() = url.encodedPath.endsWith("/auth/refresh")

    private fun http(session: SessionManager, handler: suspend MockRequestHandleScope.(HttpRequestData) -> HttpResponseData) =
        SifteHttp("http://test/api", session, ClientApp("android", 2), MockEngine { handler(it) }).client

    @Test fun `the next account never sends the previous account's token`() = runTest {
        val session = SessionManager(MemoryStore(null))
        val client = http(session) { ok(it.bearer ?: "guest") }
        session.signIn(Tokens("a", "ra"))
        assertEquals("a", client.get("me").bodyAsText())
        session.signOut()
        assertEquals("guest", client.get("me").bodyAsText())
        session.signIn(Tokens("b", "rb"))
        assertEquals("b", client.get("me").bodyAsText())
    }

    @Test fun `an expired token is refreshed, stored and the request repeated`() = runTest {
        val store = MemoryStore(Tokens("old", "r1"))
        val client = http(SessionManager(store)) {
            when {
                it.isRefresh -> ok("""{"accessToken":"new","refreshToken":"r2"}""")
                it.bearer == "new" -> ok("fine")
                else -> error(HttpStatusCode.Unauthorized, "token_invalid")
            }
        }
        assertEquals("fine", client.get("me").bodyAsText())
        assertEquals(Tokens("new", "r2"), store.tokens)
    }

    @Test fun `requests failing together refresh once`() = runTest {
        var refreshes = 0
        val client = http(SessionManager(MemoryStore(Tokens("old", "r1")))) {
            when {
                it.isRefresh -> { refreshes++; ok("""{"accessToken":"new","refreshToken":"r2"}""") }
                it.bearer == "new" -> ok("fine")
                else -> error(HttpStatusCode.Unauthorized, "token_invalid")
            }
        }
        List(5) { async { client.get("me").bodyAsText() } }.awaitAll().forEach { assertEquals("fine", it) }
        assertEquals(1, refreshes)
    }

    @Test fun `losing the network during a refresh keeps the user signed in`() = runTest {
        val store = MemoryStore(Tokens("old", "r1"))
        val client = http(SessionManager(store)) {
            if (it.isRefresh) throw IOException("no network") else error(HttpStatusCode.Unauthorized, "token_invalid")
        }
        val failure = runCatching { apiCall { client.get("me") } }.exceptionOrNull()
        assertTrue("$failure", failure is IOException)
        assertEquals(Tokens("old", "r1"), store.tokens)
    }

    @Test fun `a server fault during a refresh keeps the user signed in`() = runTest {
        for (status in listOf(HttpStatusCode.InternalServerError, HttpStatusCode.BadGateway, HttpStatusCode.TooManyRequests)) {
            val store = MemoryStore(Tokens("old", "r1"))
            val client = http(SessionManager(store)) {
                error(if (it.isRefresh) status else HttpStatusCode.Unauthorized, "x")
            }
            val failure = runCatching { apiCall { client.get("me") } }.exceptionOrNull()
            assertEquals(status.value, (failure as ApiException).status)
            assertEquals(Tokens("old", "r1"), store.tokens)
        }
    }

    @Test fun `a rejected refresh token signs the user out`() = runTest {
        val store = MemoryStore(Tokens("old", "r1"))
        val session = SessionManager(store)
        val client = http(session) { error(HttpStatusCode.Unauthorized, if (it.isRefresh) "refresh_invalid" else "token_invalid") }
        val failure = runCatching { apiCall { client.get("me") } }.exceptionOrNull()
        assertEquals(401, (failure as ApiException).status)
        assertNull(store.tokens)
        assertEquals(false, session.signedIn.value)
    }

    @Test fun `signing out while a refresh is running is not undone by it`() = runTest {
        val store = MemoryStore(Tokens("old", "r1"))
        val session = SessionManager(store)
        val client = http(session) {
            if (it.isRefresh) { session.signOut(); ok("""{"accessToken":"new","refreshToken":"r2"}""") }
            else error(HttpStatusCode.Unauthorized, "token_invalid")
        }
        runCatching { client.get("me") }
        assertNull(store.tokens)
    }

    @Test fun `a public page that rejects an expired token is asked again with the new one`() = runTest {
        val session = SessionManager(MemoryStore(Tokens("old", "r1")))
        val client = http(session) {
            when {
                it.isRefresh -> ok("""{"accessToken":"new","refreshToken":"r2"}""")
                it.bearer == "old" -> error(HttpStatusCode.Unauthorized, "token_invalid")
                else -> ok(it.bearer ?: "guest")
            }
        }
        assertEquals("new", client.get("listings/1/full").bodyAsText())
        session.signOut()
        assertEquals("guest", client.get("listings/1/full").bodyAsText())
    }

    @Test fun `only the auth call that ends every session carries the token`() = runTest {
        val session = SessionManager(MemoryStore(Tokens("old", "r1")))
        val client = http(session) {
            when {
                it.isRefresh -> ok("""{"accessToken":"new","refreshToken":"r2"}""")
                it.bearer == "old" -> error(HttpStatusCode.Unauthorized, "token_invalid")
                else -> ok(it.bearer ?: "guest")
            }
        }
        assertEquals("guest", client.post("auth/logout").bodyAsText())
        assertEquals("new", client.post("auth/logout-all").bodyAsText())
    }

    @Test fun `leaving tells the server while the tokens still work, and is not stopped by a failure`() = runTest {
        val store = MemoryStore(Tokens("a", "ra"))
        val session = SessionManager(store)
        val steps = mutableListOf<String>()
        session.beforeSignOut = { steps += "push ${store.tokens?.accessToken}"; throw IOException("no network") }
        session.signOut { steps += "revoke $it"; throw IOException("no network") }
        assertEquals(listOf("push a", "revoke ra"), steps)
        assertNull(store.tokens)
        assertEquals(false, session.signedIn.value)
    }

    @Test fun `closing the screen does not stop a sign-out`() = runTest {
        val store = MemoryStore(Tokens("a", "ra"))
        val session = SessionManager(store)
        val leaving = launch { session.signOut { delay(1_000) } }
        yield()
        leaving.cancelAndJoin()
        assertNull(store.tokens)
        assertEquals(false, session.signedIn.value)
    }
}
