package az.sifte.core.network

import io.ktor.client.engine.mock.MockEngine
import io.ktor.client.engine.mock.respond
import io.ktor.http.HttpHeaders
import io.ktor.http.HttpStatusCode
import io.ktor.http.headersOf
import kotlinx.coroutines.async
import kotlinx.coroutines.awaitAll
import kotlinx.coroutines.test.runTest
import org.junit.Assert.assertEquals
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Test

class AppConfigTest {
    private object NoTokens : TokenStore {
        override suspend fun read(): Tokens? = null
        override suspend fun write(tokens: Tokens?) = Unit
    }

    private var requests = 0
    private var status = HttpStatusCode.OK
    private var body = """{"login":{"googleClientId":"test-client","phone":false},"promotions":false}"""

    private val appConfig = AppConfig(
        SifteHttp("http://test/api", SessionManager(NoTokens), ClientApp("android", 2), MockEngine {
            requests++
            respond(body, status, headersOf(HttpHeaders.ContentType, "application/json"))
        }),
    )

    @Test fun `the answer is asked for once`() = runTest {
        List(3) { async { appConfig.load() } }.awaitAll()
        assertEquals(ClientConfig(LoginOptions("test-client", phone = false), promotions = false), appConfig.load())
        assertEquals(1, requests)
    }

    @Test fun `a failure is not remembered`() = runTest {
        status = HttpStatusCode.BadGateway
        assertTrue(runCatching { appConfig.load() }.isFailure)
        assertNull(appConfig.config.value)
        status = HttpStatusCode.OK
        assertEquals("test-client", appConfig.load().login.googleClientId)
        assertEquals(2, requests)
    }

    @Test fun `fresh asks again`() = runTest {
        appConfig.load()
        body = """{"login":{"googleClientId":null,"phone":true},"promotions":true}"""
        assertEquals(ClientConfig(LoginOptions(null, phone = true), promotions = true), appConfig.load(fresh = true))
        assertEquals(true, appConfig.config.value?.promotions)
    }

    @Test fun `push settings are optional`() = runTest {
        assertNull(appConfig.load().push)
        body = """{"login":{},"promotions":false,"push":null}"""
        assertNull(appConfig.load(fresh = true).push)
        body = """{"login":{},"push":{"projectId":"p","applicationId":"1:2:android:3","apiKey":"k","senderId":"2"}}"""
        assertEquals(PushConfig("p", "1:2:android:3", "k", "2"), appConfig.load(fresh = true).push)
    }
}
