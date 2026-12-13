package az.kendli.feature.inbox.data

import az.kendli.core.network.KendliJson
import io.socket.client.IO
import io.socket.client.Socket
import java.net.URI
import kotlinx.coroutines.flow.MutableSharedFlow
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.SharedFlow
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.flow.asSharedFlow
import kotlinx.coroutines.flow.asStateFlow
import org.json.JSONObject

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
 * The library reconnects by itself after network drops; when the server rejects the token
 * (it disconnects us), [connect] must be called again with a fresh token.
 */
class ChatSocket(private val origin: String) {
    private val _connected = MutableStateFlow(false)
    val connected: StateFlow<Boolean> = _connected.asStateFlow()

    private val _events = MutableSharedFlow<ChatEvent>(extraBufferCapacity = 64)
    val events: SharedFlow<ChatEvent> = _events.asSharedFlow()

    /** Read by the client on every (re)connect, so updating the token here is enough. */
    private val auth = HashMap<String, String>()
    private var socket: Socket? = null
    /** Once closed (view model cleared) a late connect() from a background thread must not open a new socket. */
    private var closed = false

    @Synchronized
    fun connect(accessToken: String) {
        if (closed) return
        auth["token"] = accessToken
        val s = socket ?: create().also { socket = it }
        if (!s.connected()) s.connect()
    }

    fun sendTyping(conversationId: String) {
        val s = socket ?: return
        if (s.connected()) s.emit("typing", JSONObject().put("conversationId", conversationId))
    }

    @Synchronized
    fun close() {
        socket?.let { it.off(); it.disconnect(); it.close() }
        socket = null
        closed = true
        _connected.value = false
    }

    private fun create(): Socket {
        val options = IO.Options.builder()
            .setPath("/socket.io")
            .setAuth(auth)
            .setReconnection(true)
            .setReconnectionDelay(2_000)
            .setReconnectionDelayMax(15_000)
            .build()
        return IO.socket(URI.create(origin.trimEnd('/') + "/chat"), options).apply {
            on(Socket.EVENT_CONNECT) { _connected.value = true }
            on(Socket.EVENT_DISCONNECT) { _connected.value = false }
            on(Socket.EVENT_CONNECT_ERROR) { _connected.value = false }
            on("message") { args -> parse(args)?.let { json -> decodeMessage(json)?.let { _events.tryEmit(ChatEvent.Message(it)) } } }
            on("read") { args ->
                val json = parse(args) ?: return@on
                val conversationId = json.optString("conversationId")
                val readerId = json.optString("readerId").takeIf { it.isNotEmpty() && it != "null" }
                val readAt = json.optString("readAt").takeIf { it.isNotEmpty() && it != "null" }
                if (conversationId.isNotEmpty()) _events.tryEmit(ChatEvent.Read(conversationId, readerId, readAt))
            }
            on("typing") { args ->
                val json = parse(args) ?: return@on
                val conversationId = json.optString("conversationId")
                val userId = json.optString("userId")
                if (conversationId.isNotEmpty() && userId.isNotEmpty()) _events.tryEmit(ChatEvent.Typing(conversationId, userId))
            }
        }
    }

    private fun parse(args: Array<out Any?>): JSONObject? = args.firstOrNull() as? JSONObject

    private fun decodeMessage(json: JSONObject): MessageDto? =
        runCatching { KendliJson.decodeFromString(MessageDto.serializer(), json.toString()) }.getOrNull()
}
