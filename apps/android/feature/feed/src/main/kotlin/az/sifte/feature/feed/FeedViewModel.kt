package az.sifte.feature.feed

import androidx.lifecycle.ViewModel
import androidx.lifecycle.viewModelScope
import az.sifte.core.model.Category
import az.sifte.core.model.ListingCard
import az.sifte.core.network.SessionManager
import az.sifte.feature.feed.data.CommentAuthor
import az.sifte.feature.feed.data.FeedApi
import az.sifte.feature.feed.data.FeedComment
import az.sifte.feature.feed.data.FeedMe
import az.sifte.feature.feed.data.Reaction
import kotlinx.coroutines.Job
import kotlinx.coroutines.async
import kotlinx.coroutines.channels.Channel
import kotlinx.coroutines.coroutineScope
import kotlinx.coroutines.flow.Flow
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.flow.asStateFlow
import kotlinx.coroutines.flow.receiveAsFlow
import kotlinx.coroutines.flow.update
import kotlinx.coroutines.launch
import kotlinx.coroutines.sync.Mutex
import kotlinx.coroutines.sync.withLock

enum class LoadStatus { Loading, Ready, Error }

/** A listing's translated title and description; [showing] switches between it and the original. */
data class TranslationUi(
    val loading: Boolean = false,
    val title: String? = null,
    val text: String? = null,
    val showing: Boolean = false,
)

/** The comments sheet of one listing. */
data class CommentsUi(
    val listingId: String,
    val isOwner: Boolean = false,
    val myId: String? = null,
    val items: List<FeedComment> = emptyList(),
    val loading: Boolean = true,
    val error: FeedMessage? = null,
    val nextCursor: String? = null,
    val loadingMore: Boolean = false,
    val sending: Boolean = false,
    /** Goes up after each successful post, so the input can clear itself. */
    val sentCount: Int = 0,
    val deleting: Set<String> = emptySet(),
)

data class FeedUiState(
    val category: Category? = null,
    val items: List<ListingCard> = emptyList(),
    val status: LoadStatus = LoadStatus.Loading,
    val error: FeedMessage? = null,
    val page: Int = 0,
    val hasMore: Boolean = false,
    val loadingMore: Boolean = false,
    val loadMoreFailed: Boolean = false,
    val details: Map<String, FeedDetails> = emptyMap(),
    val reactions: Map<String, Reactions> = emptyMap(),
    val translations: Map<String, TranslationUi> = emptyMap(),
    /** Listing whose phone number or chat is being opened. */
    val calling: String? = null,
    val comments: CommentsUi? = null,
    val signedIn: Boolean = false,
    /** Pull to refresh is running (the old cards stay on screen meanwhile). */
    val refreshing: Boolean = false,
    /** When the first page was last loaded (epoch millis; 0 = never), for the 2-minute rule. */
    val loadedAt: Long = 0L,
    /** Goes up when a refresh starts the feed again from the first card. */
    val generation: Int = 0,
)

/** One-off things the screen does: open a screen or an app, or show a short message. */
sealed interface FeedEffect {
    data object OpenLogin : FeedEffect
    data class OpenChat(val conversationId: String) : FeedEffect
    data class Dial(val phone: String) : FeedEffect
    data class Share(val text: String) : FeedEffect
    data class Show(val message: FeedMessage) : FeedEffect
}

class FeedViewModel(
    private val api: FeedApi,
    private val session: SessionManager,
    private val seen: SeenListings,
) : ViewModel() {

    private val _state = MutableStateFlow(FeedUiState())
    val state: StateFlow<FeedUiState> = _state.asStateFlow()

    private val _effects = Channel<FeedEffect>(Channel.BUFFERED)
    val effects: Flow<FeedEffect> = _effects.receiveAsFlow()

    private var pageJob: Job? = null
    private var refreshJob: Job? = null
    private var commentsJob: Job? = null
    private val detailsInFlight = mutableSetOf<String>()
    private val reactionLock = Mutex()
    private var currentIndex = 0
    private var me: FeedMe? = null

    init {
        loadPage(reset = true)
        viewModelScope.launch {
            var previous: Boolean? = null
            session.signedIn.collect { signed ->
                _state.update { it.copy(signedIn = signed == true) }
                if (signed != null && signed != previous) {
                    if (previous != null || _state.value.reactions.isNotEmpty()) onAccountChanged()
                    previous = signed
                }
            }
        }
    }

    // region Pages

    fun selectCategory(category: Category?) {
        val s = _state.value
        if (category == s.category && s.status == LoadStatus.Ready) return
        _state.update {
            it.copy(category = category, items = emptyList(), page = 0, hasMore = false, loadingMore = false, loadMoreFailed = false)
        }
        loadPage(reset = true)
    }

    fun retry() = loadPage(reset = true)

    fun loadMore() = loadPage(reset = false)

    private fun loadPage(reset: Boolean) {
        if (!reset && (pageJob?.isActive == true || refreshJob?.isActive == true || !_state.value.hasMore)) return
        pageJob?.cancel()
        if (reset) refreshJob?.cancel()
        _state.update {
            if (reset) it.copy(status = LoadStatus.Loading, error = null, loadMoreFailed = false, loadingMore = false, refreshing = false)
            else it.copy(loadingMore = true, loadMoreFailed = false)
        }
        val category = _state.value.category
        val next = if (reset) 1 else _state.value.page + 1
        pageJob = viewModelScope.launch {
            attempt { api.page(category, next) }
                .onSuccess { result ->
                    if (reset) currentIndex = 0
                    _state.update { s ->
                        s.copy(
                            items = appendUnique(if (reset) emptyList() else s.items, result.items),
                            page = next,
                            hasMore = result.hasMore && next < MAX_SEARCH_PAGE,
                            status = LoadStatus.Ready,
                            loadingMore = false,
                            loadedAt = if (reset) System.currentTimeMillis() else s.loadedAt,
                        )
                    }
                    // A page of only repeats adds nothing new; keep going so the user is not stuck at the end.
                    val now = _state.value
                    if (!reset && shouldPrefetch(currentIndex, now.items.size, now.hasMore, now.loadingMore)) {
                        pageJob = null
                        loadPage(reset = false)
                    }
                }
                .onFailure { e ->
                    _state.update { s ->
                        if (reset) s.copy(status = LoadStatus.Error, error = messageOf(e))
                        else s.copy(loadingMore = false, loadMoreFailed = true)
                    }
                }
        }
    }

    /** Pull to refresh, or back from posting: page 1 again, starting over from the first card. */
    fun refresh() = reloadFirstPage(quiet = false)

    /**
     * In the background when the feed is older than 2 minutes. The cards are replaced only while the
     * user is still on the first one; further down only the counters of the visible cards are updated.
     */
    fun refreshQuietly() {
        if (_state.value.status != LoadStatus.Ready) return
        if (currentIndex == 0) reloadFirstPage(quiet = true) else refreshVisible()
    }

    /** Likes, saves and comment counts of the card on screen and the next one, fetched again. */
    fun refreshVisible() {
        val items = _state.value.items
        listOfNotNull(items.getOrNull(currentIndex), items.getOrNull(currentIndex + 1)).forEach { item ->
            viewModelScope.launch {
                attempt { api.engagement(item.id) }.onSuccess { e ->
                    _state.update { it.copy(reactions = it.reactions + (item.id to e.toReactions())) }
                }
            }
        }
    }

    private fun reloadFirstPage(quiet: Boolean) {
        if (refreshJob?.isActive == true || _state.value.status == LoadStatus.Loading) return
        pageJob?.cancel()
        _state.update { it.copy(refreshing = !quiet, loadingMore = false) }
        val category = _state.value.category
        refreshJob = viewModelScope.launch {
            attempt { api.page(category, 1) }
                .onSuccess { result ->
                    if (quiet && currentIndex != 0) {
                        // The user moved on while this was loading: leave the cards where they are.
                        _state.update { it.copy(loadedAt = System.currentTimeMillis()) }
                        refreshVisible()
                        return@onSuccess
                    }
                    currentIndex = 0
                    _state.update { s ->
                        s.copy(
                            items = appendUnique(emptyList(), result.items),
                            page = 1,
                            hasMore = result.hasMore && 1 < MAX_SEARCH_PAGE,
                            status = LoadStatus.Ready,
                            error = null,
                            loadingMore = false,
                            loadMoreFailed = false,
                            refreshing = false,
                            // Quietly: the old counters stay until the fresh ones below arrive (no flicker).
                            reactions = if (quiet) s.reactions else emptyMap(),
                            details = if (quiet) s.details else emptyMap(),
                            loadedAt = System.currentTimeMillis(),
                            generation = if (quiet) s.generation else s.generation + 1,
                        )
                    }
                    val items = _state.value.items
                    listOfNotNull(items.getOrNull(0), items.getOrNull(1)).forEach { loadDetails(it.id) }
                    if (quiet) refreshVisible()
                }
                .onFailure { e ->
                    _state.update { it.copy(refreshing = false) }
                    if (!quiet) {
                        if (_state.value.items.isEmpty()) {
                            _state.update { it.copy(status = LoadStatus.Error, error = messageOf(e)) }
                        } else {
                            fail(e)
                        }
                    }
                }
        }
    }

    /** Called when the pager comes to rest on [index]. */
    fun onPageSettled(index: Int) {
        currentIndex = index
        val s = _state.value
        val item = s.items.getOrNull(index) ?: return
        loadDetails(item.id)
        s.items.getOrNull(index + 1)?.let { loadDetails(it.id) }
        if (seen.markSeen(item.id)) {
            viewModelScope.launch { attempt { api.recordEvent(item.id, "view") } }
        }
        if (shouldPrefetch(index, s.items.size, s.hasMore, s.loadingMore)) loadPage(reset = false)
    }

    /** Extra photos, seller and description from /full, counters from /engagement — each fetched once. */
    private fun loadDetails(id: String) {
        val s = _state.value
        val needDetails = id !in s.details
        val needReactions = id !in s.reactions
        if ((!needDetails && !needReactions) || !detailsInFlight.add(id)) return
        viewModelScope.launch {
            try {
                coroutineScope {
                    val engagement = async { if (needReactions) attempt { api.engagement(id) }.getOrNull() else null }
                    if (needDetails) {
                        attempt { api.full(id) }.onSuccess { full ->
                            val d = full.toDetails()
                            _state.update { s ->
                                val c = s.comments?.takeIf { it.listingId == id }?.copy(isOwner = d.isOwner)
                                s.copy(details = s.details + (id to d), comments = c ?: s.comments)
                            }
                        }
                    }
                    engagement.await()?.let { e ->
                        _state.update { it.copy(reactions = it.reactions + (id to e.toReactions())) }
                    }
                }
            } finally {
                detailsInFlight.remove(id)
            }
        }
    }

    /**
     * Signing in or out changes likedByMe / savedByMe and isOwner, so both are fetched again;
     * an open comments sheet forgets who the viewer was.
     */
    private fun onAccountChanged() {
        me = null
        _state.update { s ->
            s.copy(
                reactions = emptyMap(),
                details = emptyMap(),
                comments = s.comments?.copy(myId = null, isOwner = false),
            )
        }
        val items = _state.value.items
        listOfNotNull(items.getOrNull(currentIndex), items.getOrNull(currentIndex + 1)).forEach { loadDetails(it.id) }
        if (_state.value.signedIn && _state.value.comments != null) viewModelScope.launch { ensureMe() }
    }

    // endregion

    // region Rail actions

    fun toggleLike(id: String) = react(id, Reaction.Like)

    fun toggleSave(id: String) = react(id, Reaction.Save)

    private fun react(id: String, reaction: Reaction) {
        if (!_state.value.signedIn) {
            send(FeedEffect.OpenLogin)
            return
        }
        val current = _state.value.reactions[id]
        if (current == null) {
            loadDetails(id)
            return
        }
        _state.update { it.copy(reactions = it.reactions + (id to current.toggle(reaction))) }
        viewModelScope.launch {
            // Requests run one at a time and always send the latest wanted state, so fast double taps end right.
            reactionLock.withLock {
                val wanted = _state.value.reactions[id]?.isOn(reaction) ?: return@withLock
                attempt { api.setReaction(id, reaction, wanted) }.onFailure { e ->
                    _state.update { s ->
                        val now = s.reactions[id]
                        if (now != null && now.isOn(reaction) == wanted) s.copy(reactions = s.reactions + (id to now.toggle(reaction))) else s
                    }
                    fail(e)
                }
            }
        }
    }

    fun share(id: String) {
        val s = _state.value
        val title = s.details[id]?.title ?: s.items.firstOrNull { it.id == id }?.title ?: return
        send(FeedEffect.Share(shareText(title, id)))
        viewModelScope.launch { attempt { api.recordEvent(id, "share") } }
    }

    /** Reveals the number (guests too) and opens the phone's dialer. */
    fun call(id: String) {
        if (_state.value.calling != null) return
        _state.update { it.copy(calling = id) }
        viewModelScope.launch {
            attempt { api.contact(id) }
                .onSuccess { send(FeedEffect.Dial(it.phone)) }
                .onFailure { e ->
                    if (messageOf(e) == FeedMessage.NoPhone) {
                        _state.update { s -> s.copy(details = s.details[id]?.let { s.details + (id to it.copy(hasPhone = false)) } ?: s.details) }
                    }
                    fail(e)
                }
            _state.update { it.copy(calling = null) }
        }
    }

    /** Opens the chat with the seller, starting one if needed. */
    fun writeMessage(id: String) {
        if (_state.value.calling != null) return
        if (!_state.value.signedIn) {
            send(FeedEffect.OpenLogin)
            return
        }
        _state.update { it.copy(calling = id) }
        viewModelScope.launch {
            attempt { api.startConversation(id) }
                .onSuccess { send(FeedEffect.OpenChat(it.id)) }
                .onFailure { fail(it) }
            _state.update { it.copy(calling = null) }
        }
    }

    fun translate(id: String, target: String) {
        val existing = _state.value.translations[id]
        if (existing != null) {
            if (!existing.loading) {
                _state.update { it.copy(translations = it.translations + (id to existing.copy(showing = !existing.showing))) }
            }
            return
        }
        _state.update { it.copy(translations = it.translations + (id to TranslationUi(loading = true))) }
        viewModelScope.launch {
            attempt { api.translateListing(id, target) }
                .onSuccess { r ->
                    if (r.sameLanguage) {
                        _state.update { it.copy(translations = it.translations - id) }
                        send(FeedEffect.Show(FeedMessage.SameLanguage))
                    } else {
                        _state.update {
                            it.copy(translations = it.translations + (id to TranslationUi(title = r.title, text = r.text, showing = true)))
                        }
                    }
                }
                .onFailure { e ->
                    _state.update { it.copy(translations = it.translations - id) }
                    val message = translateMessageOf(e)
                    if (message == FeedMessage.SignIn) send(FeedEffect.OpenLogin) else send(FeedEffect.Show(message))
                }
        }
    }

    // endregion

    // region Comments

    fun openComments(id: String) {
        val s = _state.value
        _state.update {
            it.copy(comments = CommentsUi(listingId = id, isOwner = s.details[id]?.isOwner == true, myId = me?.id))
        }
        loadComments(id, cursor = null)
        if (s.signedIn && me == null) {
            viewModelScope.launch { ensureMe() }
        }
    }

    fun closeComments() {
        commentsJob?.cancel()
        _state.update { it.copy(comments = null) }
    }

    fun retryComments() {
        val c = _state.value.comments ?: return
        _state.update { it.copy(comments = c.copy(loading = true, error = null)) }
        loadComments(c.listingId, cursor = null)
    }

    fun loadMoreComments() {
        val c = _state.value.comments ?: return
        val cursor = c.nextCursor ?: return
        if (c.loadingMore || c.loading) return
        _state.update { it.copy(comments = c.copy(loadingMore = true)) }
        loadComments(c.listingId, cursor)
    }

    private fun loadComments(listingId: String, cursor: String?) {
        commentsJob?.cancel()
        commentsJob = viewModelScope.launch {
            attempt { api.comments(listingId, cursor) }
                .onSuccess { page ->
                    updateComments(listingId) { c ->
                        val merged = if (cursor == null) page.items else (c.items + page.items).distinctBy { it.id }
                        c.copy(items = merged, nextCursor = page.nextCursor, loading = false, loadingMore = false, error = null)
                    }
                }
                .onFailure { e ->
                    updateComments(listingId) { c ->
                        if (cursor == null) c.copy(loading = false, error = messageOf(e)) else c.copy(loadingMore = false)
                    }
                    if (cursor != null) fail(e)
                }
        }
    }

    fun sendComment(text: String) {
        val c = _state.value.comments ?: return
        if (!_state.value.signedIn) {
            send(FeedEffect.OpenLogin)
            return
        }
        if (c.sending) return
        val body = text.trim()
        if (!commentInputValid(body)) {
            send(FeedEffect.Show(FeedMessage.Invalid))
            return
        }
        updateComments(c.listingId) { it.copy(sending = true) }
        viewModelScope.launch {
            attempt { api.addComment(c.listingId, body) }
                .onSuccess { created ->
                    val author = ensureMe()
                    val comment = FeedComment(
                        id = created.id,
                        body = created.body,
                        lang = created.lang,
                        parentId = created.parentId,
                        createdAt = created.createdAt,
                        author = CommentAuthor(
                            id = author?.id,
                            name = author?.name,
                            avatarUrl = author?.avatarUrl,
                            verifiedLevel = author?.verifiedLevel ?: 0,
                            isSeller = c.isOwner,
                        ),
                    )
                    updateComments(c.listingId) {
                        it.copy(items = listOf(comment) + it.items, sending = false, sentCount = it.sentCount + 1, myId = author?.id ?: it.myId)
                    }
                    adjustCommentCount(c.listingId, +1)
                }
                .onFailure { e ->
                    updateComments(c.listingId) { it.copy(sending = false) }
                    fail(e)
                }
        }
    }

    fun deleteComment(commentId: String) {
        val c = _state.value.comments ?: return
        if (commentId in c.deleting) return
        updateComments(c.listingId) { it.copy(deleting = it.deleting + commentId) }
        viewModelScope.launch {
            attempt { api.deleteComment(commentId) }
                .onSuccess {
                    updateComments(c.listingId) { it.copy(items = it.items.filterNot { x -> x.id == commentId }, deleting = it.deleting - commentId) }
                    adjustCommentCount(c.listingId, -1)
                }
                .onFailure { e ->
                    val gone = messageOf(e) == FeedMessage.CommentGone
                    updateComments(c.listingId) {
                        it.copy(
                            items = if (gone) it.items.filterNot { x -> x.id == commentId } else it.items,
                            deleting = it.deleting - commentId,
                        )
                    }
                    fail(e)
                }
        }
    }

    /** Who the viewer is (cached); null for guests or when /me fails. */
    private suspend fun ensureMe(): FeedMe? {
        me?.let { return it }
        if (!_state.value.signedIn) return null
        val fetched = attempt { api.me() }.getOrNull() ?: return null
        me = fetched
        _state.update { s -> s.comments?.let { s.copy(comments = it.copy(myId = fetched.id)) } ?: s }
        return fetched
    }

    private fun updateComments(listingId: String, change: (CommentsUi) -> CommentsUi) {
        _state.update { s ->
            val c = s.comments
            if (c == null || c.listingId != listingId) s else s.copy(comments = change(c))
        }
    }

    private fun adjustCommentCount(listingId: String, delta: Int) {
        _state.update { s ->
            val r = s.reactions[listingId] ?: return@update s
            s.copy(reactions = s.reactions + (listingId to r.withComments(delta)))
        }
    }

    // endregion

    private fun fail(error: Throwable) {
        val message = messageOf(error)
        send(if (message == FeedMessage.SignIn) FeedEffect.OpenLogin else FeedEffect.Show(message))
    }

    private fun send(effect: FeedEffect) {
        _effects.trySend(effect)
    }
}
