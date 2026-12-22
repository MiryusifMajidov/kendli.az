package az.sifte.feature.inbox.ui

import kotlinx.coroutines.IO
import kotlinx.io.files.Path
import kotlinx.io.files.SystemFileSystem
import az.sifte.core.ui.nowMillis
import androidx.lifecycle.SavedStateHandle
import androidx.lifecycle.ViewModel
import androidx.lifecycle.viewModelScope
import androidx.navigation.toRoute
import az.sifte.core.navigation.ChatRoute
import az.sifte.core.network.SessionManager
import az.sifte.feature.inbox.data.ChatEvent
import az.sifte.feature.inbox.data.ChatSocket
import az.sifte.feature.inbox.data.ConversationDto
import az.sifte.feature.inbox.data.InboxApi
import az.sifte.feature.inbox.data.MessageDto
import az.sifte.feature.inbox.logic.ChatMessage
import az.sifte.feature.inbox.logic.InboxError
import az.sifte.feature.inbox.logic.LOCAL_PREFIX
import az.sifte.feature.inbox.logic.MAX_TEXT_LENGTH
import az.sifte.feature.inbox.logic.MessageKind
import az.sifte.feature.inbox.logic.Outgoing
import az.sifte.feature.inbox.logic.SendStatus
import az.sifte.feature.inbox.logic.confirmSent
import az.sifte.feature.inbox.logic.hasUnreadIncoming
import az.sifte.feature.inbox.logic.inboxErrorOf
import az.sifte.feature.inbox.logic.jwtSubject
import az.sifte.feature.inbox.logic.markIncomingRead
import az.sifte.feature.inbox.logic.markOutgoingRead
import az.sifte.feature.inbox.logic.parseIsoMillis
import az.sifte.feature.inbox.logic.mergeMessages
import az.sifte.feature.inbox.logic.sendableText
import az.sifte.feature.inbox.logic.toChatMessage
import az.sifte.feature.inbox.logic.updateLocal
import az.sifte.feature.inbox.logic.voiceSeconds
import kotlinx.coroutines.CancellationException
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.Job
import kotlinx.coroutines.async
import kotlinx.coroutines.channels.Channel
import kotlinx.coroutines.coroutineScope
import kotlinx.coroutines.delay
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.flow.asStateFlow
import kotlinx.coroutines.flow.receiveAsFlow
import kotlinx.coroutines.flow.update
import kotlinx.coroutines.isActive
import kotlinx.coroutines.launch
import kotlinx.coroutines.withContext

/** The other person and the listing the conversation is about. */
data class ChatHeader(
    val otherId: String,
    val otherName: String?,
    val otherDeleted: Boolean,
    val verified: Boolean,
    val listingId: String,
    val listingTitle: String,
    val listingPriceQ: Long?,
    val listingPhotoUrl: String?,
    val listingUnitQ: Long? = null,
    val listingUnit: String? = null,
    val listingQuantity: String? = null,
)

data class ChatUiState(
    val loading: Boolean = true,
    /** Set when the conversation itself could not be opened. */
    val error: InboxError? = null,
    val header: ChatHeader? = null,
    val myId: String? = null,
    /** Newest first, including messages still being sent. */
    val messages: List<ChatMessage> = emptyList(),
    val nextCursor: String? = null,
    val loadingOlder: Boolean = false,
    val draft: String = "",
    /** True when the other person is the seller and has a number, so it can be revealed. */
    val canCall: Boolean = false,
    val calling: Boolean = false,
    val blockedByMe: Boolean = false,
    val blocking: Boolean = false,
    val otherTyping: Boolean = false,
    /** Socket connected; when false the screen polls every 15 s. */
    val live: Boolean = false,
    /** Pull to refresh is running. */
    val refreshing: Boolean = false,
    /** When the newest messages were last fetched (epoch millis; 0 = never), for the 2-minute rule. */
    val loadedAt: Long = 0L,
)

enum class ChatNotice { VoiceTooShort, Blocked, Unblocked }

sealed interface ChatEffect {
    data class Dial(val phone: String) : ChatEffect
    data class Toast(val error: InboxError) : ChatEffect
    data class Notice(val notice: ChatNotice) : ChatEffect
}

class ChatViewModel(
    private val savedStateHandle: SavedStateHandle,
    private val api: InboxApi,
    private val socket: ChatSocket,
    private val session: SessionManager,
) : ViewModel() {

    val conversationId: String = savedStateHandle.toRoute<ChatRoute>().conversationId

    // The draft survives process death; everything else is reloaded from the API.
    private val _state = MutableStateFlow(ChatUiState(draft = savedStateHandle.get<String>(KEY_DRAFT).orEmpty()))
    val state: StateFlow<ChatUiState> = _state.asStateFlow()

    private val _effects = Channel<ChatEffect>(Channel.BUFFERED)
    val effects = _effects.receiveAsFlow()

    private var localCounter = 0
    private var visible = false
    private var markingRead = false
    private var lastTypingSentAt = 0L
    private var typingJob: Job? = null
    private var realtimeStarted = false

    init {
        load()
    }

    fun load() {
        _state.update { it.copy(loading = true, error = null) }
        viewModelScope.launch {
            try {
                val myId = jwtSubject(session.tokens()?.accessToken) ?: api.myId()
                // coroutineScope turns a failed request into a plain exception caught below.
                // A missing thread or a non-member gets 404 conversation_not_found → InboxError.ConversationNotFound.
                val (conversation, first) = coroutineScope {
                    val one = async { api.conversation(conversationId) }
                    val page = async { api.messages(conversationId) }
                    one.await() to page.await()
                }
                _state.update {
                    it.copy(
                        loading = false,
                        myId = myId,
                        header = conversation.toHeader(),
                        messages = mergeMessages(it.messages, first.items.map { m -> m.toUi() }),
                        nextCursor = first.nextCursor,
                        loadedAt = nowMillis(),
                    )
                }
                markReadIfNeeded()
                checkCanCall(conversation, myId)
                startRealtime()
            } catch (e: CancellationException) {
                throw e
            } catch (e: Exception) {
                _state.update { it.copy(loading = false, error = inboxErrorOf(e)) }
            }
        }
    }

    /** Pull to refresh: the conversation (listing, names) and the newest messages again. */
    fun refresh() {
        val s = _state.value
        if (s.loading || s.refreshing) return
        if (s.error != null || s.header == null) {
            load()
            return
        }
        _state.update { it.copy(refreshing = true) }
        viewModelScope.launch {
            try {
                val conversation = api.conversation(conversationId)
                _state.update { it.copy(header = conversation.toHeader()) }
            } catch (e: CancellationException) {
                throw e
            } catch (e: Exception) {
                // Keep the old header; the messages below are still worth fetching.
            }
            pollLatest()
            _state.update { it.copy(refreshing = false) }
        }
    }

    /** Back in the app after a while: the newest messages, without a spinner. */
    fun refreshQuietly() {
        val s = _state.value
        if (s.loading || s.refreshing || s.header == null) return
        viewModelScope.launch { pollLatest() }
    }

    /** The screen reports when it is on top, so messages are only marked read when the user can see them. */
    fun setVisible(isVisible: Boolean) {
        visible = isVisible
        if (isVisible) markReadIfNeeded()
    }

    fun onDraftChange(text: String) {
        val draft = text.take(MAX_TEXT_LENGTH)
        _state.update { it.copy(draft = draft) }
        savedStateHandle[KEY_DRAFT] = draft
        val now = nowMillis()
        if (text.isNotBlank() && now - lastTypingSentAt > TYPING_INTERVAL_MS) {
            lastTypingSentAt = now
            socket.sendTyping(conversationId)
        }
    }

    fun sendDraft() {
        val text = sendableText(_state.value.draft) ?: return
        _state.update { it.copy(draft = "") }
        savedStateHandle[KEY_DRAFT] = ""
        enqueue(Outgoing.Text(text))
    }

    fun sendQuickReply(text: String) {
        sendableText(text)?.let { enqueue(Outgoing.Text(it)) }
    }

    /** Called by the recorder when the user taps send. Too-short clips are dropped with a hint. */
    fun sendVoice(path: String, durationMs: Long) {
        val seconds = voiceSeconds(durationMs)
        if (seconds == null) {
            deleteQuietly(path)
            _effects.trySend(ChatEffect.Notice(ChatNotice.VoiceTooShort))
            return
        }
        enqueue(Outgoing.Voice(path, seconds))
    }

    fun retry(localId: String) {
        val message = _state.value.messages.firstOrNull { it.id == localId } ?: return
        val outgoing = message.outgoing ?: return
        _state.update { it.copy(messages = updateLocal(it.messages, localId) { m -> m.copy(status = SendStatus.Sending) }) }
        deliver(localId, outgoing)
    }

    fun discard(localId: String) {
        val message = _state.value.messages.firstOrNull { it.id == localId } ?: return
        (message.outgoing as? Outgoing.Voice)?.let { deleteQuietly(it.filePath) }
        _state.update { it.copy(messages = it.messages.filterNot { m -> m.id == localId }) }
    }

    fun loadOlder() {
        val s = _state.value
        val cursor = s.nextCursor ?: return
        if (s.loadingOlder || s.loading) return
        _state.update { it.copy(loadingOlder = true) }
        viewModelScope.launch {
            try {
                val page = api.messages(conversationId, cursor)
                _state.update {
                    it.copy(
                        loadingOlder = false,
                        messages = mergeMessages(it.messages, page.items.map { m -> m.toUi() }),
                        nextCursor = page.nextCursor,
                    )
                }
            } catch (e: CancellationException) {
                throw e
            } catch (e: Exception) {
                _state.update { it.copy(loadingOlder = false) }
                _effects.trySend(ChatEffect.Toast(inboxErrorOf(e)))
            }
        }
    }

    fun call() {
        val listingId = _state.value.header?.listingId ?: return
        if (_state.value.calling) return
        _state.update { it.copy(calling = true) }
        viewModelScope.launch {
            try {
                val contact = api.contact(listingId)
                _effects.trySend(ChatEffect.Dial(contact.phone))
            } catch (e: CancellationException) {
                throw e
            } catch (e: Exception) {
                val error = inboxErrorOf(e)
                if (error == InboxError.NoPhone) _state.update { it.copy(canCall = false) }
                _effects.trySend(ChatEffect.Toast(error))
            } finally {
                _state.update { it.copy(calling = false) }
            }
        }
    }

    fun block() = setBlocked(true)

    fun unblock() = setBlocked(false)

    private fun setBlocked(block: Boolean) {
        val otherId = _state.value.header?.otherId ?: return
        if (_state.value.blocking) return
        _state.update { it.copy(blocking = true) }
        viewModelScope.launch {
            try {
                if (block) api.block(otherId) else api.unblock(otherId)
                _state.update { it.copy(blocking = false, blockedByMe = block) }
                _effects.trySend(ChatEffect.Notice(if (block) ChatNotice.Blocked else ChatNotice.Unblocked))
            } catch (e: CancellationException) {
                throw e
            } catch (e: Exception) {
                _state.update { it.copy(blocking = false) }
                _effects.trySend(ChatEffect.Toast(inboxErrorOf(e)))
            }
        }
    }

    // --- sending ---

    private fun enqueue(outgoing: Outgoing) {
        val myId = _state.value.myId ?: return
        val localId = LOCAL_PREFIX + (++localCounter)
        val placeholder = ChatMessage(
            id = localId,
            senderId = myId,
            kind = if (outgoing is Outgoing.Voice) MessageKind.Voice else MessageKind.Text,
            body = (outgoing as? Outgoing.Text)?.body,
            mediaUrl = (outgoing as? Outgoing.Voice)?.filePath,
            durationS = (outgoing as? Outgoing.Voice)?.durationS,
            createdAtMs = nowMillis(),
            read = false,
            status = SendStatus.Sending,
            outgoing = outgoing,
        )
        _state.update { it.copy(messages = mergeMessages(it.messages, listOf(placeholder))) }
        deliver(localId, outgoing)
    }

    private fun deliver(localId: String, outgoing: Outgoing) {
        viewModelScope.launch {
            try {
                val sent = when (outgoing) {
                    is Outgoing.Text -> api.sendText(conversationId, outgoing.body)
                    is Outgoing.Voice -> {
                        val key = outgoing.mediaKey ?: api.uploadVoice(outgoing.filePath, outgoing.durationS).key.also { key ->
                            _state.update {
                                it.copy(messages = updateLocal(it.messages, localId) { m -> m.copy(outgoing = outgoing.copy(mediaKey = key)) })
                            }
                        }
                        api.sendVoice(conversationId, key, outgoing.durationS)
                    }
                }
                _state.update { it.copy(messages = confirmSent(it.messages, localId, sent.toUi())) }
                if (outgoing is Outgoing.Voice) deleteQuietly(outgoing.filePath)
            } catch (e: CancellationException) {
                throw e
            } catch (e: Exception) {
                _state.update { it.copy(messages = updateLocal(it.messages, localId) { m -> m.copy(status = SendStatus.Failed) }) }
                _effects.trySend(ChatEffect.Toast(inboxErrorOf(e)))
            }
        }
    }

    // --- read receipts and realtime ---

    private fun markReadIfNeeded() {
        val s = _state.value
        val myId = s.myId ?: return
        if (!visible || markingRead || !hasUnreadIncoming(s.messages, myId)) return
        markingRead = true
        viewModelScope.launch {
            try {
                api.markRead(conversationId)
                _state.update { it.copy(messages = markIncomingRead(it.messages, myId)) }
            } catch (e: CancellationException) {
                throw e
            } catch (e: Exception) {
                // Not worth bothering the user: the next open or poll marks them again.
            } finally {
                markingRead = false
            }
        }
    }

    private fun startRealtime() {
        if (realtimeStarted) return
        realtimeStarted = true
        viewModelScope.launch { socket.events.collect { onEvent(it) } }
        viewModelScope.launch {
            var wasLive = false
            socket.connected.collect { live ->
                _state.update { it.copy(live = live) }
                // Catch up on anything sent while the socket was down.
                if (live && !wasLive) pollLatest()
                wasLive = live
            }
        }
        viewModelScope.launch {
            connectSocket()
            while (isActive) {
                delay(POLL_INTERVAL_MS)
                if (!socket.connected.value) {
                    // The poll also refreshes an expired access token, which the socket then reuses.
                    pollLatest()
                    connectSocket()
                }
            }
        }
    }

    private suspend fun connectSocket() {
        val token = session.tokens()?.accessToken ?: return
        withContext(Dispatchers.IO) { runCatching { socket.connect(token) } }
    }

    private fun onEvent(event: ChatEvent) {
        when (event) {
            is ChatEvent.Message -> if (event.message.conversationId == conversationId) {
                val incoming = event.message.toUi()
                _state.update {
                    it.copy(
                        messages = mergeMessages(it.messages, listOf(incoming)),
                        otherTyping = if (incoming.senderId != it.myId) false else it.otherTyping,
                    )
                }
                markReadIfNeeded()
            }
            is ChatEvent.Read -> if (event.conversationId == conversationId) {
                val myId: String? = _state.value.myId
                val readerId: String? = event.readerId
                if (readerId == null || myId == null) {
                    // Older servers did not say who read: re-reading the newest page gives exact ticks.
                    viewModelScope.launch { pollLatest() }
                } else if (readerId == myId) {
                    // I read it on another device.
                    _state.update { it.copy(messages = markIncomingRead(it.messages, myId)) }
                } else {
                    _state.update { it.copy(messages = markOutgoingRead(it.messages, myId, parseIsoMillis(event.readAt))) }
                }
            }
            is ChatEvent.Typing -> if (event.conversationId == conversationId && event.userId != _state.value.myId) {
                _state.update { it.copy(otherTyping = true) }
                typingJob?.cancel()
                typingJob = viewModelScope.launch {
                    delay(TYPING_SHOWN_MS)
                    _state.update { it.copy(otherTyping = false) }
                }
            }
        }
    }

    private suspend fun pollLatest() {
        try {
            val page = api.messages(conversationId)
            _state.update {
                it.copy(
                    messages = mergeMessages(it.messages, page.items.map { m -> m.toUi() }),
                    nextCursor = if (it.messages.isEmpty()) page.nextCursor else it.nextCursor,
                    loadedAt = nowMillis(),
                )
            }
            markReadIfNeeded()
        } catch (e: CancellationException) {
            throw e
        } catch (e: Exception) {
            // Offline: the next poll tries again.
        }
    }

    private fun checkCanCall(conversation: ConversationDto, myId: String) {
        viewModelScope.launch {
            val listing = api.listingOwner(conversation.listing.id)
            val owner = listing?.userId
            _state.update { s ->
                s.copy(
                    canCall = conversation.otherParty.canCall && owner != null && owner != myId && owner == conversation.otherParty.id,
                    // The conversation carries only the total; the listing adds the unit so rent/services read "80 ₼ / gün".
                    header = if (listing == null) s.header else s.header?.copy(
                        listingUnitQ = listing.priceUnitQ,
                        listingUnit = listing.unit,
                        listingQuantity = listing.quantity,
                    ),
                )
            }
        }
    }

    private fun MessageDto.toUi(): ChatMessage = toChatMessage().copy(mediaUrl = api.absoluteUrl(mediaUrl))

    private fun ConversationDto.toHeader() = ChatHeader(
        otherId = otherParty.id,
        otherName = otherParty.name,
        otherDeleted = otherParty.deleted,
        verified = otherParty.verifiedLevel > 0,
        listingId = listing.id,
        listingTitle = listing.title,
        listingPriceQ = listing.priceTotalQ,
        listingPhotoUrl = listing.photoUrl,
    )

    private fun deleteQuietly(path: String) {
        viewModelScope.launch(Dispatchers.IO) { runCatching { SystemFileSystem.delete(Path(path), mustExist = false) } }
    }

    override fun onCleared() {
        socket.close()
    }

    private companion object {
        const val POLL_INTERVAL_MS = 15_000L
        const val KEY_DRAFT = "chat_draft"
        const val TYPING_INTERVAL_MS = 2_000L
        const val TYPING_SHOWN_MS = 4_000L
    }
}
