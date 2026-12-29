package az.sifte.feature.inbox.data

import az.sifte.core.network.SessionManager
import az.sifte.core.ui.nowMillis
import az.sifte.feature.inbox.logic.ChatMessage
import az.sifte.feature.inbox.logic.InboxError
import az.sifte.feature.inbox.logic.LOCAL_PREFIX
import az.sifte.feature.inbox.logic.MessageKind
import az.sifte.feature.inbox.logic.Outgoing
import az.sifte.feature.inbox.logic.SendStatus
import az.sifte.feature.inbox.logic.confirmSent
import az.sifte.feature.inbox.logic.inboxErrorOf
import az.sifte.feature.inbox.logic.updateLocal
import kotlinx.coroutines.CancellationException
import kotlinx.coroutines.CoroutineDispatcher
import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.IO
import kotlinx.coroutines.SupervisorJob
import kotlinx.coroutines.cancelChildren
import kotlinx.coroutines.flow.Flow
import kotlinx.coroutines.flow.MutableSharedFlow
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.SharedFlow
import kotlinx.coroutines.flow.asSharedFlow
import kotlinx.coroutines.flow.distinctUntilChanged
import kotlinx.coroutines.flow.map
import kotlinx.coroutines.flow.update
import kotlinx.coroutines.launch
import kotlinx.io.files.Path
import kotlinx.io.files.SystemFileSystem

/**
 * Messages written on this phone. Koin keeps one for the whole app, so leaving the chat does not stop a message
 * that is still being sent, and a failed one is still there, with its retry, when the chat is opened again.
 */
class Outbox(
    private val api: InboxApi,
    session: SessionManager,
    dispatcher: CoroutineDispatcher = Dispatchers.IO,
) {
    private val sending = SupervisorJob()
    private val scope = CoroutineScope(sending + dispatcher)

    /** Per conversation: sending, failed, and those already stored by the server. */
    private val messages = MutableStateFlow<Map<String, List<ChatMessage>>>(emptyMap())
    private var localCounter = 0

    /** A message that could not be sent: its conversation and the reason. */
    private val _failures = MutableSharedFlow<Pair<String, InboxError>>(extraBufferCapacity = 8)
    val failures: SharedFlow<Pair<String, InboxError>> = _failures.asSharedFlow()

    init {
        // Whatever is left belongs to the account that signed out; the next one must not send it.
        CoroutineScope(SupervisorJob() + dispatcher).launch {
            session.signedIn.collect { signedIn -> if (signedIn == false) clear() }
        }
    }

    fun of(conversationId: String): Flow<List<ChatMessage>> = messages.map { it[conversationId].orEmpty() }.distinctUntilChanged()

    fun send(conversationId: String, myId: String, outgoing: Outgoing) {
        val voice = outgoing as? Outgoing.Voice
        val message = ChatMessage(
            id = LOCAL_PREFIX + (++localCounter),
            senderId = myId,
            kind = if (voice != null) MessageKind.Voice else MessageKind.Text,
            body = (outgoing as? Outgoing.Text)?.body,
            mediaUrl = voice?.filePath,
            durationS = voice?.durationS,
            createdAtMs = nowMillis(),
            read = false,
            status = SendStatus.Sending,
            outgoing = outgoing,
        )
        change(conversationId) { it + message }
        deliver(conversationId, message.id, outgoing)
    }

    fun retry(conversationId: String, localId: String) {
        val message = find(conversationId, localId)?.takeIf { it.status == SendStatus.Failed } ?: return
        val outgoing = message.outgoing ?: return
        change(conversationId) { updateLocal(it, localId) { m -> m.copy(status = SendStatus.Sending) } }
        deliver(conversationId, localId, outgoing)
    }

    fun discard(conversationId: String, localId: String) {
        val message = find(conversationId, localId) ?: return
        change(conversationId) { it.filterNot { m -> m.id == localId } }
        scope.launch { deleteRecording(message.outgoing) }
    }

    private fun deliver(conversationId: String, localId: String, outgoing: Outgoing) {
        scope.launch {
            try {
                val sent = when (outgoing) {
                    is Outgoing.Text -> api.sendText(conversationId, outgoing.body)
                    is Outgoing.Voice -> {
                        val key = outgoing.mediaKey ?: api.uploadVoice(outgoing.filePath, outgoing.durationS).key.also { key ->
                            change(conversationId) { updateLocal(it, localId) { m -> m.copy(outgoing = outgoing.copy(mediaKey = key)) } }
                        }
                        api.sendVoice(conversationId, key, outgoing.durationS)
                    }
                }
                change(conversationId) { confirmSent(it, localId, api.toChatMessage(sent)) }
                deleteRecording(outgoing)
            } catch (e: CancellationException) {
                throw e
            } catch (e: Exception) {
                change(conversationId) { updateLocal(it, localId) { m -> m.copy(status = SendStatus.Failed) } }
                _failures.tryEmit(conversationId to inboxErrorOf(e))
            }
        }
    }

    private fun clear() {
        sending.cancelChildren()
        val left = messages.value.values.flatten()
        messages.value = emptyMap()
        left.forEach { deleteRecording(it.outgoing) }
    }

    private fun find(conversationId: String, localId: String) = messages.value[conversationId]?.firstOrNull { it.id == localId }

    private fun change(conversationId: String, block: (List<ChatMessage>) -> List<ChatMessage>) =
        messages.update { it + (conversationId to block(it[conversationId].orEmpty())) }

    private fun deleteRecording(outgoing: Outgoing?) {
        if (outgoing is Outgoing.Voice) runCatching { SystemFileSystem.delete(Path(outgoing.filePath), mustExist = false) }
    }
}
