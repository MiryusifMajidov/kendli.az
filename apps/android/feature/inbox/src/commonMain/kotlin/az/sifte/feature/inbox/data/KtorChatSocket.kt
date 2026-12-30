package az.sifte.feature.inbox.data

import az.sifte.core.network.SifteJson
import io.ktor.client.HttpClient
import io.ktor.client.engine.HttpClientEngine
import io.ktor.client.plugins.websocket.WebSockets
import io.ktor.client.plugins.websocket.webSocket
import io.ktor.websocket.Frame
import io.ktor.websocket.readText
import kotlin.coroutines.cancellation.CancellationException
import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.Job
import kotlinx.coroutines.SupervisorJob
import kotlinx.coroutines.cancel
import kotlinx.coroutines.channels.Channel
import kotlinx.coroutines.delay
import kotlinx.coroutines.flow.MutableSharedFlow
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.SharedFlow
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.flow.asSharedFlow
import kotlinx.coroutines.flow.asStateFlow
import kotlinx.coroutines.launch
import kotlinx.coroutines.withTimeout
import kotlinx.serialization.json.JsonArray
import kotlinx.serialization.json.JsonObject
import kotlinx.serialization.json.JsonPrimitive
import kotlinx.serialization.json.buildJsonArray
import kotlinx.serialization.json.buildJsonObject
import kotlinx.serialization.json.contentOrNull
import kotlinx.serialization.json.intOrNull
import kotlinx.serialization.json.jsonObject
import kotlinx.serialization.json.jsonPrimitive
import kotlinx.serialization.json.put

private const val NAMESPACE = "/chat"

/** One text frame from the server: an Engine.IO 4 packet, with the Socket.IO 5 packet inside it. */
internal sealed interface SocketPacket {
    /** The transport is open. The server sends a ping at least every [silenceMs]; longer silence means a dead line. */
    data class Open(val silenceMs: Long) : SocketPacket
    data object Ping : SocketPacket
    /** The namespace accepted us. */
    data object Joined : SocketPacket
    /** The server refused or ended this session; a new token is needed. */
    data object Refused : SocketPacket
    data class Event(val name: String, val body: JsonObject) : SocketPacket
    data object Other : SocketPacket
}

internal fun parsePacket(text: String): SocketPacket = when {
    text.startsWith("0") -> {
        val open = runCatching { SifteJson.parseToJsonElement(text.drop(1)).jsonObject }.getOrNull()
        fun ms(key: String, default: Int) = (open?.get(key) as? JsonPrimitive)?.intOrNull ?: default
        SocketPacket.Open(ms("pingInterval", 25_000).toLong() + ms("pingTimeout", 20_000))
    }
    text == "2" -> SocketPacket.Ping
    text.startsWith("40$NAMESPACE") -> SocketPacket.Joined
    text == "1" || text.startsWith("41") || text.startsWith("44") -> SocketPacket.Refused
    text.startsWith("42$NAMESPACE,") -> parseEvent(text.removePrefix("42$NAMESPACE,"))
    else -> SocketPacket.Other
}

private fun parseEvent(payload: String): SocketPacket = runCatching {
    // An acknowledgement id may stand between the namespace and the array.
    val array = SifteJson.parseToJsonElement(payload.dropWhile { it.isDigit() }) as JsonArray
    SocketPacket.Event(array[0].jsonPrimitive.content, array[1].jsonObject)
}.getOrDefault(SocketPacket.Other)

internal fun joinPacket(accessToken: String): String = "40$NAMESPACE,${buildJsonObject { put("token", accessToken) }}"

internal fun typingPacket(conversationId: String): String =
    "42$NAMESPACE," + buildJsonArray {
        add(JsonPrimitive("typing"))
        add(buildJsonObject { put("conversationId", conversationId) })
    }

/** The same events, by the same rules, as the Android client reads them. */
internal fun chatEventOf(packet: SocketPacket.Event): ChatEvent? {
    fun text(key: String) = (packet.body[key] as? JsonPrimitive)?.contentOrNull?.takeIf { it.isNotEmpty() }
    return when (packet.name) {
        "message" -> runCatching { ChatEvent.Message(SifteJson.decodeFromJsonElement(MessageDto.serializer(), packet.body)) }.getOrNull()
        "read" -> text("conversationId")?.let { ChatEvent.Read(it, text("readerId"), text("readAt")) }
        "typing" -> {
            val conversationId = text("conversationId") ?: return null
            ChatEvent.Typing(conversationId, text("userId") ?: return null)
        }
        else -> null
    }
}

/** [ChatSocket] over a plain WebSocket, for iPhone, where the Java Socket.IO client does not run. */
class KtorChatSocket(origin: String, private val clientHeaders: Map<String, String>, engine: HttpClientEngine) : ChatSocket {
    private val url = origin.trimEnd('/').replaceFirst("http", "ws") + "/socket.io/?EIO=4&transport=websocket"
    private val client = HttpClient(engine) { install(WebSockets) }

    /** One thread for the fields below. */
    private val scope = CoroutineScope(SupervisorJob() + Dispatchers.Default.limitedParallelism(1))
    private val _connected = MutableStateFlow(false)
    override val connected: StateFlow<Boolean> = _connected.asStateFlow()
    private val _events = MutableSharedFlow<ChatEvent>(extraBufferCapacity = 64)
    override val events: SharedFlow<ChatEvent> = _events.asSharedFlow()
    private val toSend = Channel<String>(capacity = 8)
    private var token = ""
    private var loop: Job? = null

    override fun connect(accessToken: String) {
        scope.launch {
            token = accessToken
            if (loop?.isActive != true) loop = scope.launch { keepConnected() }
        }
    }

    override fun sendTyping(conversationId: String) {
        if (_connected.value) toSend.trySend(typingPacket(conversationId))
    }

    override fun close() {
        _connected.value = false
        scope.cancel()
        client.close()
    }

    private suspend fun keepConnected() {
        var wait = FIRST_RETRY_MS
        while (true) {
            var joined = false
            val refused = try {
                session { joined = true }
            } catch (e: CancellationException) {
                // A timeout of our own is a dropped line; anything else means we were closed.
                if (!scope.isActiveNow()) throw e
                false
            } catch (_: Throwable) {
                false
            }
            _connected.value = false
            if (refused) return
            if (joined) wait = FIRST_RETRY_MS
            delay(wait)
            wait = (wait * 2).coerceAtMost(LAST_RETRY_MS)
        }
    }

    private fun CoroutineScope.isActiveNow() = coroutineContext[Job]?.isActive == true

    /** Runs one connection to its end; true when the server refused the token. */
    private suspend fun session(onJoined: () -> Unit): Boolean {
        var refused = false
        client.webSocket(url, request = { clientHeaders.forEach { (name, value) -> headers.append(name, value) } }) {
            var silence = CONNECT_TIMEOUT_MS
            val sender = launch { for (text in toSend) send(Frame.Text(text)) }
            while (!refused) {
                val frame = withTimeout(silence) { incoming.receive() } as? Frame.Text ?: continue
                when (val packet = parsePacket(frame.readText())) {
                    is SocketPacket.Open -> { silence = packet.silenceMs; send(Frame.Text(joinPacket(token))) }
                    SocketPacket.Ping -> send(Frame.Text("3"))
                    SocketPacket.Joined -> { onJoined(); _connected.value = true }
                    SocketPacket.Refused -> refused = true
                    is SocketPacket.Event -> chatEventOf(packet)?.let { _events.tryEmit(it) }
                    SocketPacket.Other -> Unit
                }
            }
            sender.cancel()
        }
        return refused
    }

    private companion object {
        const val CONNECT_TIMEOUT_MS = 20_000L
        const val FIRST_RETRY_MS = 2_000L
        const val LAST_RETRY_MS = 15_000L
    }
}
