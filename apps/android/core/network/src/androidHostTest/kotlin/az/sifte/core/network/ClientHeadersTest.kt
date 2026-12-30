package az.sifte.core.network

import io.ktor.client.engine.mock.MockEngine
import io.ktor.client.engine.mock.respond
import io.ktor.client.request.HttpRequestData
import io.ktor.client.request.get
import io.ktor.http.HttpHeaders
import io.ktor.http.HttpStatusCode
import io.ktor.http.headersOf
import kotlinx.coroutines.test.runTest
import org.junit.Assert.assertEquals
import org.junit.Test

class ClientHeadersTest {
    private class MemoryStore(var tokens: Tokens?) : TokenStore {
        override suspend fun read() = tokens
        override suspend fun write(tokens: Tokens?) { this.tokens = tokens }
    }

    private val sent = mutableListOf<Pair<String, String?>>()

    private fun client(build: Long? = 7, tokens: Tokens? = null) =
        SifteHttp("https://test/api", SessionManager(MemoryStore(tokens)), ClientApp("android", build), MockEngine { request ->
            sent += request.url.toString() to request.client
            when {
                request.url.encodedPath.endsWith("/moved") -> respond("", HttpStatusCode.Found, headersOf(HttpHeaders.Location, "https://pictures.example/a.jpg"))
                request.url.encodedPath.endsWith("/auth/refresh") ->
                    respond("""{"accessToken":"new","refreshToken":"r2"}""", HttpStatusCode.OK, headersOf(HttpHeaders.ContentType, "application/json"))
                request.headers[HttpHeaders.Authorization] == "Bearer old" -> respond("{}", HttpStatusCode.Unauthorized)
                else -> respond("ok")
            }
        }).client

    private val HttpRequestData.client: String? get() = headers["x-client-platform"]?.let { "$it ${headers["x-client-build"]}" }

    @Test fun `every request to our API says which app it is`() = runTest {
        client(tokens = Tokens("old", "r1")).get("me")
        assertEquals(
            listOf("https://test/api/me" to "android 7", "https://test/api/auth/refresh" to "android 7", "https://test/api/me" to "android 7"),
            sent,
        )
    }

    @Test fun `other hosts learn nothing`() = runTest {
        val client = client()
        client.get("https://tiles.example/api/1.png")
        client.get("http://test/api/config")
        client.get("https://test/media/a.jpg")
        assertEquals(listOf(null, null, null), sent.map { it.second })
        sent.clear()
        client.get("moved")
        assertEquals(listOf("https://test/api/moved" to "android 7", "https://pictures.example/a.jpg" to null), sent)
    }

    @Test fun `an unknown build is left out`() = runTest {
        client(build = null).get("me")
        assertEquals("android null", sent.single().second)
    }
}
