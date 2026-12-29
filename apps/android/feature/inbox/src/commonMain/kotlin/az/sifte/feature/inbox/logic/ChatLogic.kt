package az.sifte.feature.inbox.logic

import az.sifte.feature.inbox.data.MessageDto

enum class MessageKind { Text, Voice, Image, Other }

enum class SendStatus { Sent, Sending, Failed }

/** What a not-yet-sent message holds, so a failed one can be sent again. */
sealed interface Outgoing {
    data class Text(val body: String) : Outgoing
    /** [mediaKey] is set once the recording is uploaded, so a retry does not upload twice. */
    data class Voice(val filePath: String, val durationS: Int, val mediaKey: String? = null) : Outgoing
}

/** A chat message as the screen shows it. Local (unsent) messages have ids starting with [LOCAL_PREFIX]. */
data class ChatMessage(
    val id: String,
    val senderId: String,
    val kind: MessageKind,
    val body: String?,
    val mediaUrl: String?,
    val durationS: Int?,
    val createdAtMs: Long,
    val read: Boolean,
    val status: SendStatus = SendStatus.Sent,
    val outgoing: Outgoing? = null,
)

const val LOCAL_PREFIX = "local-"

fun messageKind(type: String): MessageKind = when (type) {
    "text" -> MessageKind.Text
    "voice" -> MessageKind.Voice
    "image" -> MessageKind.Image
    else -> MessageKind.Other
}

fun MessageDto.toChatMessage(): ChatMessage = ChatMessage(
    id = id,
    senderId = senderId,
    kind = messageKind(type),
    body = body,
    mediaUrl = mediaUrl,
    durationS = durationS,
    createdAtMs = parseIsoMillis(createdAt) ?: 0L,
    read = readAt != null,
)

/** Newest first, ties broken by id, the order the API pages in. */
private val NEWEST_FIRST = compareByDescending<ChatMessage> { it.createdAtMs }.thenByDescending { it.id }

/**
 * Adds [incoming] to [current]: same id → incoming wins (fresher read state), result newest first.
 * A message that is already marked read never goes back to unread.
 */
fun mergeMessages(current: List<ChatMessage>, incoming: List<ChatMessage>): List<ChatMessage> {
    if (incoming.isEmpty()) return current
    val byId = LinkedHashMap<String, ChatMessage>(current.size + incoming.size)
    current.forEach { byId[it.id] = it }
    incoming.forEach { m ->
        val old = byId[m.id]
        byId[m.id] = if (old != null && old.read && !m.read) m.copy(read = true) else m
    }
    return byId.values.sortedWith(NEWEST_FIRST)
}

/** Swaps the local placeholder [localId] for the stored message (which the socket may have delivered already). */
fun confirmSent(current: List<ChatMessage>, localId: String, sent: ChatMessage): List<ChatMessage> =
    mergeMessages(current.filterNot { it.id == localId }, listOf(sent))

/** Puts this phone's own messages ([own]: sending, failed, just sent) into the thread in place of the ones shown before. */
fun withOutbox(current: List<ChatMessage>, own: List<ChatMessage>): List<ChatMessage> =
    mergeMessages(current.filterNot { it.id.startsWith(LOCAL_PREFIX) }, own)

fun updateLocal(current: List<ChatMessage>, localId: String, change: (ChatMessage) -> ChatMessage): List<ChatMessage> =
    current.map { if (it.id == localId) change(it) else it }

/** True when the other side wrote something the signed-in user has not marked read yet. */
fun hasUnreadIncoming(messages: List<ChatMessage>, myId: String): Boolean =
    messages.any { it.senderId != myId && !it.read && it.status == SendStatus.Sent }

/** After POST /read succeeded: every incoming message counts as read. */
fun markIncomingRead(messages: List<ChatMessage>, myId: String): List<ChatMessage> =
    messages.map { if (it.senderId != myId && !it.read) it.copy(read = true) else it }

/**
 * After the other person read the thread (socket `read` event): every stored message I sent up to
 * [readAtMs] counts as read. Messages sent after that moment stay unread; null means "all of them".
 */
fun markOutgoingRead(messages: List<ChatMessage>, myId: String, readAtMs: Long?): List<ChatMessage> =
    messages.map {
        val covered = readAtMs == null || it.createdAtMs <= readAtMs
        if (it.senderId == myId && !it.read && it.status == SendStatus.Sent && covered) it.copy(read = true) else it
    }

/** Rows of the reversed chat list: messages newest first, each day closed by its separator (shown above it). */
sealed interface ChatItem {
    val key: String
    data class Bubble(val message: ChatMessage, val mine: Boolean) : ChatItem {
        override val key: String get() = "m:" + message.id
    }
    data class DaySeparator(val label: DayLabel, val dayKey: Int) : ChatItem {
        override val key: String get() = "d:$dayKey"
    }
}

/**
 * Builds the list for a `reverseLayout` LazyColumn from newest-first [messages]. In reversed layout the
 * item after a day's oldest message is drawn above it, which is where the day separator belongs.
 */
fun buildChatItems(messages: List<ChatMessage>, myId: String, nowMs: Long, zone: Zone): List<ChatItem> {
    val out = ArrayList<ChatItem>(messages.size + 8)
    messages.forEachIndexed { i, m ->
        out += ChatItem.Bubble(m, mine = m.senderId == myId)
        val day = localDay(m.createdAtMs, zone).key
        val next = messages.getOrNull(i + 1)
        if (next == null || localDay(next.createdAtMs, zone).key != day) {
            out += ChatItem.DaySeparator(dayLabel(m.createdAtMs, nowMs, zone), day)
        }
    }
    return out
}

/** The inbox row preview: the API writes "Səsli mesaj" / "Şəkil" for media, which the app shows with an icon. */
enum class PreviewKind { Text, Voice, Image, None }

fun previewKind(lastMessage: String?): PreviewKind = when (lastMessage?.trim()) {
    null, "" -> PreviewKind.None
    "Səsli mesaj" -> PreviewKind.Voice
    "Şəkil" -> PreviewKind.Image
    else -> PreviewKind.Text
}

/** Clamps a recording length to what POST /conversations/:id/messages accepts (1..60 s). */
fun voiceSeconds(durationMs: Long): Int? {
    if (durationMs < 1_000) return null
    return ((durationMs + 500) / 1_000).toInt().coerceIn(1, MAX_VOICE_SECONDS)
}

const val MAX_VOICE_SECONDS = 60
const val MAX_TEXT_LENGTH = 2000

/** Trimmed text ready to send, or null when there is nothing to send. */
fun sendableText(draft: String): String? = draft.trim().takeIf { it.isNotEmpty() }?.take(MAX_TEXT_LENGTH)
