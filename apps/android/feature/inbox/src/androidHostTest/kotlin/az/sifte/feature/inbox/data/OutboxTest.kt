package az.sifte.feature.inbox.data

import az.sifte.core.network.SessionManager
import az.sifte.core.network.TokenStore
import az.sifte.core.network.Tokens
import az.sifte.feature.inbox.logic.InboxError
import az.sifte.feature.inbox.logic.Outgoing
import az.sifte.feature.inbox.logic.SendStatus
import az.sifte.feature.inbox.logic.toChatMessage
import io.mockk.coEvery
import io.mockk.coVerify
import io.mockk.every
import io.mockk.mockk
import java.io.IOException
import kotlinx.coroutines.CompletableDeferred
import kotlinx.coroutines.ExperimentalCoroutinesApi
import kotlinx.coroutines.flow.first
import kotlinx.coroutines.launch
import kotlinx.coroutines.test.TestScope
import kotlinx.coroutines.test.UnconfinedTestDispatcher
import kotlinx.coroutines.test.runTest
import org.junit.Assert.assertEquals
import org.junit.Assert.assertTrue
import org.junit.Test

@OptIn(ExperimentalCoroutinesApi::class)
class OutboxTest {
    private object NoTokens : TokenStore {
        override suspend fun read(): Tokens? = null
        override suspend fun write(tokens: Tokens?) = Unit
    }

    private val session = SessionManager(NoTokens)
    private val api = mockk<InboxApi> { every { toChatMessage(any()) } answers { firstArg<MessageDto>().toChatMessage() } }
    private fun stored(id: String) = MessageDto(id = id, conversationId = "c", senderId = "me", type = "text", createdAt = "2025-12-14T10:00:00Z")
    private fun TestScope.outbox() = Outbox(api, session, UnconfinedTestDispatcher(testScheduler))

    @Test fun `a message is kept per conversation until the server has it`() = runTest {
        val reply = CompletableDeferred<MessageDto>()
        coEvery { api.sendText("c", "salam") } coAnswers { reply.await() }
        val outbox = outbox()
        outbox.send("c", "me", Outgoing.Text("salam"))
        assertEquals(SendStatus.Sending, outbox.of("c").first().single().status)
        assertTrue(outbox.of("other").first().isEmpty())
        reply.complete(stored("m1"))
        assertEquals("m1", outbox.of("c").first().single().id)
    }

    @Test fun `a failed voice note stays and the retry does not upload it again`() = runTest {
        coEvery { api.uploadVoice("a.m4a", 5) } returns VoiceUploadDto("key")
        coEvery { api.sendVoice("c", "key", 5) } throws IOException("offline")
        val outbox = outbox()
        val failures = mutableListOf<Pair<String, InboxError>>()
        backgroundScope.launch(UnconfinedTestDispatcher(testScheduler)) { outbox.failures.collect { failures += it } }
        outbox.send("c", "me", Outgoing.Voice("a.m4a", 5))
        val failed = outbox.of("c").first().single()
        assertEquals(SendStatus.Failed, failed.status)
        assertEquals(listOf("c" to InboxError.Network), failures)
        coEvery { api.sendVoice("c", "key", 5) } returns stored("m1")
        outbox.retry("c", failed.id)
        assertEquals("m1", outbox.of("c").first().single().id)
        coVerify(exactly = 1) { api.uploadVoice(any(), any()) }
    }

    @Test fun `nothing is left for the next account`() = runTest {
        val reply = CompletableDeferred<MessageDto>()
        coEvery { api.sendText(any(), any()) } coAnswers { reply.await() }
        val outbox = outbox()
        outbox.send("c", "me", Outgoing.Text("salam"))
        session.signOut()
        reply.complete(stored("m1"))
        assertTrue(outbox.of("c").first().isEmpty())
    }
}
