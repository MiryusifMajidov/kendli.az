package az.sifte.feature.inbox.data

import az.sifte.core.network.SifteJson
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

/** [ChatSocket] with the Java Socket.IO client. */
class AndroidChatSocket(private val origin: String, private val clientHeaders: Map<String, String>) : ChatSocket {
    private val _connected = MutableStateFlow(false)
    override val connected: StateFlow<Boolean> = _connected.asStateFlow()

    private val _events = MutableSharedFlow<ChatEvent>(extraBufferCapacity = 64)
    override val events: SharedFlow<ChatEvent> = _events.asSharedFlow()

    /** Read by the client on every (re)connect, so updating the token here is enough. */
    private val auth = HashMap<String, String>()
    private var socket: Socket? = null
    /** Once closed (view model cleared) a late connect() from a background thread must not open a new socket. */
    private var closed = false

    @Synchronized
    override fun connect(accessToken: String) {
        if (closed) return
        auth["token"] = accessToken
        val s = socket ?: create().also { socket = it }
        if (!s.connected()) s.connect()
    }

    override fun sendTyping(conversationId: String) {
        val s = socket ?: return
        if (s.connected()) s.emit("typing", JSONObject().put("conversationId", conversationId))
    }

    @Synchronized
    override fun close() {
        socket?.let { it.off(); it.disconnect(); it.close() }
        socket = null
        closed = true
        _connected.value = false
    }

    private fun create(): Socket {
        val options = IO.Options.builder()
            .setPath("/socket.io")
            .setAuth(auth)
            .setExtraHeaders(clientHeaders.mapValues { listOf(it.value) })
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
        runCatching { SifteJson.decodeFromString(MessageDto.serializer(), json.toString()) }.getOrNull()
}
