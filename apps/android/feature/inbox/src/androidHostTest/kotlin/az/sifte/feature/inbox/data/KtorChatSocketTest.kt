package az.sifte.feature.inbox.data

import io.ktor.client.engine.okhttp.OkHttp
import kotlinx.coroutines.flow.first
import kotlinx.coroutines.runBlocking
import kotlinx.coroutines.withTimeout
import kotlinx.coroutines.async
import kotlinx.coroutines.flow.take
import kotlinx.coroutines.flow.toList
import org.junit.Assert.assertEquals
import org.junit.Assert.assertNull
import org.junit.Assume.assumeTrue
import org.junit.Test

class KtorChatSocketTest {
    @Test fun `reads the packets the server sends`() {
        assertEquals(SocketPacket.Open(45_000), parsePacket("""0{"sid":"a","upgrades":[],"pingInterval":25000,"pingTimeout":20000,"maxPayload":1000000}"""))
        assertEquals(SocketPacket.Ping, parsePacket("2"))
        assertEquals(SocketPacket.Joined, parsePacket("""40/chat,{"sid":"b"}"""))
        assertEquals(SocketPacket.Refused, parsePacket("41/chat,"))
        assertEquals(SocketPacket.Refused, parsePacket("""44/chat,{"message":"unauthorized"}"""))
        assertEquals(SocketPacket.Other, parsePacket("6"))
        assertEquals(SocketPacket.Other, parsePacket("42/chat,not json"))
    }

    @Test fun `turns events into chat events and drops incomplete ones`() {
        fun event(text: String) = chatEventOf(parsePacket(text) as SocketPacket.Event)
        assertEquals(ChatEvent.Typing("c1", "u1"), event("""42/chat,["typing",{"conversationId":"c1","userId":"u1"}]"""))
        assertEquals(ChatEvent.Read("c1", null, null), event("""42/chat,["read",{"conversationId":"c1","readerId":null}]"""))
        assertEquals(ChatEvent.Typing("c1", "u1"), event("""42/chat,17["typing",{"conversationId":"c1","userId":"u1"}]"""))
        assertNull(event("""42/chat,["typing",{"conversationId":"c1"}]"""))
        assertNull(event("""42/chat,["message",{"id":1}]"""))
        assertNull(event("""42/chat,["something_new",{}]"""))
    }

    @Test fun `writes the packets the server expects`() {
        assertEquals("""40/chat,{"token":"a\"b"}""", joinPacket("a\"b"))
        assertEquals("""42/chat,["typing",{"conversationId":"c1"}]""", typingPacket("c1"))
    }

    /**
     * Talks to a real Socket.IO server; skipped unless one is given:
     * `node src/androidHostTest/socket-server.mjs`, then SIFTE_SOCKET_TEST=http://localhost:3977.
     */
    @Test fun `talks to a real server`() = runBlocking {
        val origin = System.getenv("SIFTE_SOCKET_TEST")
        assumeTrue(origin != null)
        withTimeout(40_000) {
            val socket = KtorChatSocket(origin!!, emptyMap(), OkHttp.create())
            try {
                val events = async { socket.events.take(2).toList() }
                socket.connect("bad")
                // Refused: it must not hammer the server with the same token.
                kotlinx.coroutines.delay(1_500)
                assertEquals(false, socket.connected.value)
                socket.connect("good")
                socket.connected.first { it }
                socket.sendTyping("c1")
                // The server drops the line after the first echo; the second needs a reconnect.
                socket.connected.first { !it }
                socket.connected.first { it }
                socket.sendTyping("c2")
                assertEquals(listOf(ChatEvent.Typing("c1", "server"), ChatEvent.Typing("c2", "server")), events.await())
            } finally {
                socket.close()
            }
        }
    }
}
