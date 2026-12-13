package az.kendli.feature.inbox.ui

import androidx.lifecycle.SavedStateHandle
import androidx.lifecycle.ViewModel
import androidx.lifecycle.viewModelScope
import androidx.navigation.toRoute
import az.kendli.core.navigation.InboxRoute
import az.kendli.feature.inbox.data.ConversationDto
import az.kendli.feature.inbox.data.InboxApi
import az.kendli.feature.inbox.data.NotificationDto
import az.kendli.feature.inbox.logic.InboxError
import az.kendli.feature.inbox.logic.NotificationTarget
import az.kendli.feature.inbox.logic.inboxErrorOf
import az.kendli.feature.inbox.logic.notificationTarget
import kotlinx.coroutines.Job
import kotlinx.coroutines.channels.Channel
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.flow.asStateFlow
import kotlinx.coroutines.flow.receiveAsFlow
import kotlinx.coroutines.flow.update
import kotlinx.coroutines.launch
import kotlinx.serialization.json.JsonPrimitive

enum class InboxTab(val route: String) {
    Messages("messages"), Notifications("notifications");

    companion object {
        fun of(route: String?): InboxTab = entries.firstOrNull { it.route == route } ?: Messages
    }
}

/** A list section that loads on its own: null [items] with no error means it is still loading. */
data class Section<T>(
    val items: List<T>? = null,
    val error: InboxError? = null,
    val refreshing: Boolean = false,
)

data class InboxUiState(
    val tab: InboxTab = InboxTab.Messages,
    val unreadMessages: Int = 0,
    val unreadNotifications: Int = 0,
    val conversations: Section<ConversationDto> = Section(),
    val notifications: Section<NotificationDto> = Section(),
    val notificationsCursor: String? = null,
    val loadingMoreNotifications: Boolean = false,
    val markingAllRead: Boolean = false,
)

sealed interface InboxEffect {
    data class Open(val target: NotificationTarget) : InboxEffect
    data class Toast(val error: InboxError) : InboxEffect
}

class InboxViewModel(private val api: InboxApi, private val savedStateHandle: SavedStateHandle) : ViewModel() {

    // The chosen tab survives process death; the route argument is only the starting tab.
    private val _state = MutableStateFlow(
        InboxUiState(tab = InboxTab.of(savedStateHandle.get<String>(KEY_TAB) ?: savedStateHandle.toRoute<InboxRoute>().tab)),
    )
    val state: StateFlow<InboxUiState> = _state.asStateFlow()

    private val _effects = Channel<InboxEffect>(Channel.BUFFERED)
    val effects = _effects.receiveAsFlow()

    private var conversationsJob: Job? = null
    private var notificationsJob: Job? = null

    init {
        refreshAll()
    }

    private var resumedOnce = false

    fun selectTab(tab: InboxTab) {
        _state.update { it.copy(tab = tab) }
        savedStateHandle[KEY_TAB] = tab.route
    }

    /** Coming back from a chat or a listing: counts and unread marks may have changed. */
    fun onResume() {
        if (resumedOnce) refreshAll() else resumedOnce = true
    }

    /** Reloads everything quietly, e.g. when the user comes back from a chat. */
    fun refreshAll() {
        loadCounts()
        loadConversations(pull = false)
        loadNotifications(pull = false)
    }

    /** Pull to refresh on the visible tab. */
    fun pullToRefresh() {
        loadCounts()
        when (_state.value.tab) {
            InboxTab.Messages -> loadConversations(pull = true)
            InboxTab.Notifications -> loadNotifications(pull = true)
        }
    }

    fun retry() = pullToRefresh()

    private fun loadCounts() = viewModelScope.launch {
        runCatching { api.counts() }.onSuccess { c ->
            _state.update { it.copy(unreadMessages = c.messages, unreadNotifications = c.notifications) }
        }
    }

    private fun loadConversations(pull: Boolean) {
        conversationsJob?.cancel()
        conversationsJob = viewModelScope.launch {
            _state.update { s ->
                s.copy(conversations = s.conversations.copy(refreshing = pull, error = if (s.conversations.items == null) null else s.conversations.error))
            }
            runCatching { api.conversations() }
                .onSuccess { list -> _state.update { it.copy(conversations = Section(items = list)) } }
                .onFailure { e ->
                    val err = inboxErrorOf(e)
                    _state.update { s ->
                        // Keep what is already on screen; only an empty screen shows the error state.
                        if (s.conversations.items != null) s.copy(conversations = s.conversations.copy(refreshing = false))
                        else s.copy(conversations = Section(error = err))
                    }
                    if (_state.value.conversations.items != null && pull) _effects.trySend(InboxEffect.Toast(err))
                }
        }
    }

    private fun loadNotifications(pull: Boolean) {
        notificationsJob?.cancel()
        notificationsJob = viewModelScope.launch {
            _state.update { s ->
                s.copy(notifications = s.notifications.copy(refreshing = pull, error = if (s.notifications.items == null) null else s.notifications.error))
            }
            runCatching { api.notifications() }
                .onSuccess { page ->
                    _state.update {
                        it.copy(
                            notifications = Section(items = page.items),
                            notificationsCursor = page.nextCursor,
                            unreadNotifications = page.unreadCount,
                            loadingMoreNotifications = false,
                        )
                    }
                }
                .onFailure { e ->
                    val err = inboxErrorOf(e)
                    _state.update { s ->
                        if (s.notifications.items != null) s.copy(notifications = s.notifications.copy(refreshing = false))
                        else s.copy(notifications = Section(error = err))
                    }
                    if (_state.value.notifications.items != null && pull) _effects.trySend(InboxEffect.Toast(err))
                }
        }
    }

    fun loadMoreNotifications() {
        val s = _state.value
        val cursor = s.notificationsCursor ?: return
        if (s.loadingMoreNotifications || s.notifications.refreshing) return
        _state.update { it.copy(loadingMoreNotifications = true) }
        viewModelScope.launch {
            runCatching { api.notifications(cursor) }
                .onSuccess { page ->
                    _state.update { st ->
                        val known = st.notifications.items.orEmpty()
                        val ids = known.mapTo(HashSet()) { it.id }
                        st.copy(
                            notifications = st.notifications.copy(items = known + page.items.filterNot { it.id in ids }),
                            notificationsCursor = page.nextCursor,
                            loadingMoreNotifications = false,
                        )
                    }
                }
                .onFailure { e ->
                    _state.update { it.copy(loadingMoreNotifications = false) }
                    _effects.trySend(InboxEffect.Toast(inboxErrorOf(e)))
                }
        }
    }

    /** Marks the notification read (optimistically) and opens what it is about. */
    fun openNotification(item: NotificationDto) {
        if (item.readAt == null) {
            _state.update { s ->
                s.copy(
                    notifications = s.notifications.copy(items = s.notifications.items?.map { if (it.id == item.id) it.copy(readAt = "now") else it }),
                    unreadNotifications = (s.unreadNotifications - 1).coerceAtLeast(0),
                )
            }
            viewModelScope.launch { runCatching { api.markNotificationRead(item.id) } }
        }
        val data = item.data.orEmpty().mapValues { (_, v) -> (v as? JsonPrimitive)?.content.orEmpty() }
        notificationTarget(item.type, data)?.let { _effects.trySend(InboxEffect.Open(it)) }
    }

    fun markAllRead() {
        if (_state.value.markingAllRead) return
        _state.update { it.copy(markingAllRead = true) }
        viewModelScope.launch {
            runCatching { api.markAllNotificationsRead() }
                .onSuccess {
                    _state.update { s ->
                        s.copy(
                            markingAllRead = false,
                            unreadNotifications = 0,
                            notifications = s.notifications.copy(items = s.notifications.items?.map { if (it.readAt == null) it.copy(readAt = "now") else it }),
                        )
                    }
                }
                .onFailure { e ->
                    _state.update { it.copy(markingAllRead = false) }
                    _effects.trySend(InboxEffect.Toast(inboxErrorOf(e)))
                }
        }
    }

    private companion object {
        const val KEY_TAB = "inbox_tab"
    }
}
