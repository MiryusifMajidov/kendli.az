package az.sifte.feature.inbox.data

import kotlinx.coroutines.flow.SharedFlow
import kotlinx.coroutines.flow.StateFlow

/** What apps/api/src/chat (gateway + ChatRealtime) pushes to the signed-in user's room. */
sealed interface ChatEvent {
    data class Message(val message: MessageDto) : ChatEvent
    /**
     * [readerId] marked the other side's messages in [conversationId] read at [readAt] (ISO-8601).
     * Both are null if the server left them out.
     */
    data class Read(val conversationId: String, val readerId: String?, val readAt: String?) : ChatEvent
    data class Typing(val conversationId: String, val userId: String) : ChatEvent
}

/**
 * Socket.IO client for the `/chat` namespace. One instance per open chat screen.
 * It reconnects by itself after network drops; when the server rejects the token
 * (it disconnects us), [connect] must be called again with a fresh token.
 */
interface ChatSocket {
    val connected: StateFlow<Boolean>
    val events: SharedFlow<ChatEvent>
    fun connect(accessToken: String)
    fun sendTyping(conversationId: String)
    fun close()
}
