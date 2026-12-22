package az.sifte.feature.detail

import az.sifte.core.ui.appLanguage
import az.sifte.core.ui.nowMillis
import androidx.lifecycle.SavedStateHandle
import androidx.lifecycle.ViewModel
import androidx.lifecycle.viewModelScope
import androidx.navigation.toRoute
import az.sifte.core.model.ListingCard
import az.sifte.core.navigation.ListingRoute
import az.sifte.core.network.SifteHttp
import az.sifte.core.network.SessionManager
import az.sifte.core.network.origin
import az.sifte.feature.detail.data.Comment
import az.sifte.feature.detail.data.DetailApi
import az.sifte.feature.detail.data.Engagement
import az.sifte.feature.detail.data.FullListing
import az.sifte.feature.detail.data.Translation
import kotlinx.coroutines.CancellationException
import kotlinx.coroutines.Job
import kotlinx.coroutines.async
import kotlinx.coroutines.coroutineScope
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.flow.asStateFlow
import kotlinx.coroutines.flow.distinctUntilChanged
import kotlinx.coroutines.flow.filterNotNull
import kotlinx.coroutines.flow.update
import kotlinx.coroutines.launch

/** What the bottom bar is busy with, so only that button shows a spinner. */
enum class ContactAction { Phone, WhatsApp, Chat }

/** One-off things the screen does for the view model (open the dialer, another screen…). */
sealed interface ListingEffect {
    data class Dial(val phone: String) : ListingEffect
    data class OpenUrl(val url: String) : ListingEffect
    data class OpenChat(val conversationId: String) : ListingEffect
    data object SignIn : ListingEffect
    data class Share(val title: String, val url: String) : ListingEffect
}

data class CommentsState(
    val items: List<Comment> = emptyList(),
    val nextCursor: String? = null,
    val loading: Boolean = false,
    val failed: Boolean = false,
    val draft: String = "",
    val sending: Boolean = false,
    val deletingId: String? = null,
)

data class ListingUiState(
    val loading: Boolean = true,
    /** Set when the page itself could not load. */
    val error: DetailError? = null,
    val full: FullListing? = null,
    val districtName: String? = null,
    val engagement: Engagement = Engagement(),
    val signedIn: Boolean = false,
    val myId: String? = null,
    val comments: CommentsState = CommentsState(),
    val similar: List<ListingCard> = emptyList(),
    val translation: Translation? = null,
    val showTranslation: Boolean = false,
    val translating: Boolean = false,
    val busy: ContactAction? = null,
    /** A short message for the snackbar. */
    val message: DetailError? = null,
    val effect: ListingEffect? = null,
    /** Pull to refresh is running. */
    val refreshing: Boolean = false,
    /** When the page was last loaded (epoch millis; 0 = never), for the 2-minute rule. */
    val loadedAt: Long = 0L,
) {
    val isOwner: Boolean get() = full?.isOwner == true
    val status: String get() = full?.listing?.status ?: "active"
    val canComment: Boolean get() = status == "active"
    val canTranslate: Boolean get() = full?.listing?.lang?.let { it != appLanguage() } == true && (full?.listing?.description?.isNotBlank() == true)
}

class ListingViewModel(
    private val savedStateHandle: SavedStateHandle,
    private val api: DetailApi,
    private val session: SessionManager,
    private val http: SifteHttp,
) : ViewModel() {

    private val id: String = savedStateHandle.toRoute<ListingRoute>().id
    private val lang = appLanguage()
    // The comment draft survives process death; everything else is reloaded from the API.
    private val _state = MutableStateFlow(ListingUiState(comments = CommentsState(draft = savedStateHandle[DRAFT_KEY] ?: "")))
    val state: StateFlow<ListingUiState> = _state.asStateFlow()

    private var viewRecorded = false
    private var loadJob: Job? = null

    init {
        // Reloads when the user signs in or out: ownership, likes and "my comments" depend on who is looking.
        // Waits until the session is known (null = tokens still being read), so an owner is never first loaded
        // as a guest: that counted a "view" on their own listing and flashed "not found" for a listing under review.
        viewModelScope.launch {
            session.signedIn.filterNotNull().distinctUntilChanged().collect { signedIn ->
                _state.update { it.copy(signedIn = signedIn, myId = if (signedIn) it.myId else null) }
                load()
            }
        }
    }

    fun retry() = load()

    /** Pull to refresh: the listing, its counters, comments and similar listings again. */
    fun refresh() {
        val s = _state.value
        if (s.full == null) {
            load()
            return
        }
        if (s.refreshing) return
        _state.update { it.copy(refreshing = true) }
        load()
    }

    /**
     * In the background (back in the app after a while, or back from editing this listing): the page
     * stays as it is until the new data arrives, and a failure shows nothing.
     */
    fun refreshQuietly() {
        val s = _state.value
        if (s.full == null || s.refreshing || loadJob?.isActive == true) return
        load(quiet = true)
    }

    private fun load(quiet: Boolean = false) {
        loadJob?.cancel()
        loadJob = viewModelScope.launch {
            if (_state.value.full == null) _state.update { it.copy(loading = true, error = null) }
            try {
                val signedIn = _state.value.signedIn
                // coroutineScope: a failed request is rethrown here instead of crashing the view model scope.
                val (listing, engagement, myId) = coroutineScope {
                    val full = async { api.full(id) }
                    val engagement = async { runCatching { api.engagement(id) }.getOrNull() }
                    val me = async { if (signedIn) runCatching { api.me().id }.getOrNull() else null }
                    Triple(full.await(), engagement.await(), me.await())
                }
                _state.update {
                    it.copy(
                        loading = false, error = null, full = listing,
                        engagement = engagement ?: it.engagement.copy(viewsCount = listing.listing.viewsCount),
                        myId = myId,
                        refreshing = false,
                        loadedAt = nowMillis(),
                    )
                }
                recordViewOnce()
                launch { loadDistrict(listing) }
                launch { loadSimilar(listing) }
                loadComments(reset = true)
            } catch (e: CancellationException) {
                throw e
            } catch (e: Throwable) {
                val error = detailErrorOf(e)
                _state.update {
                    // Keep showing a page we already have; only an empty page turns into an error screen.
                    // "Not found" always wins: e.g. the owner signed out of a listing that is still under review.
                    if (it.full != null && error != DetailError.ListingNotFound) {
                        it.copy(loading = false, refreshing = false, message = if (quiet) it.message else error)
                    } else {
                        it.copy(loading = false, refreshing = false, error = error, full = null)
                    }
                }
            }
        }
    }

    private fun recordViewOnce() {
        if (viewRecorded || _state.value.isOwner) return
        viewRecorded = true
        viewModelScope.launch { runCatching { api.recordEvent(id, "view") } }
    }

    private suspend fun loadDistrict(full: FullListing) {
        val districtId = full.listing.districtId ?: return
        val name = runCatching { api.districts(lang).firstOrNull { it.id == districtId }?.name }.getOrNull()
        _state.update { it.copy(districtName = name) }
    }

    private suspend fun loadSimilar(full: FullListing) {
        val items = runCatching { api.similar(full.listing.category, full.listing.typeId) }.getOrDefault(emptyList())
        _state.update { it.copy(similar = items.filter { card -> card.id != id }.take(10)) }
    }

    fun loadMoreComments() {
        val c = _state.value.comments
        if (c.loading || c.nextCursor == null) return
        viewModelScope.launch { loadComments(reset = false) }
    }

    fun retryComments() {
        viewModelScope.launch { loadComments(reset = _state.value.comments.items.isEmpty()) }
    }

    private suspend fun loadComments(reset: Boolean) {
        val cursor = if (reset) null else _state.value.comments.nextCursor
        _state.update { it.copy(comments = it.comments.copy(loading = true, failed = false)) }
        try {
            val page = api.comments(id, cursor)
            _state.update {
                val items = if (reset) page.items else mergeComments(it.comments.items, page.items)
                it.copy(comments = it.comments.copy(items = items, nextCursor = page.nextCursor, loading = false))
            }
        } catch (e: CancellationException) {
            throw e
        } catch (e: Throwable) {
            // A listing under review has no public comments: show none rather than an error.
            val hidden = detailErrorOf(e) == DetailError.ListingNotFound
            _state.update { it.copy(comments = it.comments.copy(loading = false, failed = !hidden)) }
        }
    }

    fun onDraftChange(text: String) {
        val draft = text.take(COMMENT_MAX)
        savedStateHandle[DRAFT_KEY] = draft
        _state.update { it.copy(comments = it.comments.copy(draft = draft)) }
    }

    fun sendComment() {
        val s = _state.value
        if (!s.signedIn) { _state.update { it.copy(effect = ListingEffect.SignIn) }; return }
        if (s.comments.sending || !commentIsSendable(s.comments.draft)) return
        viewModelScope.launch {
            _state.update { it.copy(comments = it.comments.copy(sending = true)) }
            try {
                api.addComment(id, s.comments.draft.trim())
                savedStateHandle[DRAFT_KEY] = ""
                _state.update { it.copy(comments = it.comments.copy(draft = "", sending = false), engagement = it.engagement.copy(comments = it.engagement.comments + 1)) }
                loadComments(reset = true)
            } catch (e: CancellationException) {
                throw e
            } catch (e: Throwable) {
                _state.update { it.copy(comments = it.comments.copy(sending = false), message = detailErrorOf(e)) }
            }
        }
    }

    fun deleteComment(commentId: String) {
        if (_state.value.comments.deletingId != null) return
        viewModelScope.launch {
            _state.update { it.copy(comments = it.comments.copy(deletingId = commentId)) }
            try {
                api.deleteComment(commentId)
                removeComment(commentId)
            } catch (e: CancellationException) {
                throw e
            } catch (e: Throwable) {
                val error = detailErrorOf(e)
                if (error == DetailError.CommentGone) removeComment(commentId)
                else _state.update { it.copy(comments = it.comments.copy(deletingId = null), message = error) }
            }
        }
    }

    private fun removeComment(commentId: String) {
        _state.update {
            it.copy(
                comments = it.comments.copy(items = it.comments.items.filterNot { c -> c.id == commentId }, deletingId = null),
                engagement = it.engagement.copy(comments = (it.engagement.comments - 1).coerceAtLeast(0)),
            )
        }
    }

    fun toggleLike() {
        val s = _state.value
        if (!s.signedIn) { _state.update { it.copy(effect = ListingEffect.SignIn) }; return }
        val on = !s.engagement.likedByMe
        _state.update { it.copy(engagement = it.engagement.withLike(on)) }
        viewModelScope.launch {
            runCatching { api.setLiked(id, on) }.onFailure { e ->
                if (e is CancellationException) throw e
                _state.update { it.copy(engagement = it.engagement.withLike(!on), message = detailErrorOf(e)) }
            }
        }
    }

    fun toggleSave() {
        val s = _state.value
        if (!s.signedIn) { _state.update { it.copy(effect = ListingEffect.SignIn) }; return }
        val on = !s.engagement.savedByMe
        _state.update { it.copy(engagement = it.engagement.withSave(on)) }
        viewModelScope.launch {
            runCatching { api.setSaved(id, on) }.onFailure { e ->
                if (e is CancellationException) throw e
                _state.update { it.copy(engagement = it.engagement.withSave(!on), message = detailErrorOf(e)) }
            }
        }
    }

    fun share() {
        val title = _state.value.full?.listing?.title ?: return
        _state.update { it.copy(effect = ListingEffect.Share(title, "${http.origin()}/elan/$id")) }
        viewModelScope.launch { runCatching { api.recordEvent(id, "share") } }
    }

    fun toggleTranslation() {
        val s = _state.value
        if (s.translating) return
        if (s.translation != null) { _state.update { it.copy(showTranslation = !it.showTranslation) }; return }
        viewModelScope.launch {
            _state.update { it.copy(translating = true) }
            try {
                val t = api.translateListing(id, lang)
                _state.update { it.copy(translating = false, translation = t, showTranslation = true) }
            } catch (e: CancellationException) {
                throw e
            } catch (e: Throwable) {
                _state.update { it.copy(translating = false, message = detailErrorOf(e)) }
            }
        }
    }

    fun call() = contact(ContactAction.Phone)
    fun whatsApp() = contact(ContactAction.WhatsApp)

    private fun contact(action: ContactAction) {
        if (_state.value.busy != null) return
        viewModelScope.launch {
            _state.update { it.copy(busy = action) }
            try {
                val info = api.contact(id, if (action == ContactAction.Phone) "phone" else "whatsapp")
                val effect = if (action == ContactAction.Phone) ListingEffect.Dial(info.phone) else ListingEffect.OpenUrl(info.whatsappUrl)
                _state.update { it.copy(busy = null, effect = effect) }
            } catch (e: CancellationException) {
                throw e
            } catch (e: Throwable) {
                val error = detailErrorOf(e)
                _state.update {
                    // The number went away after the page loaded: leave only "Yaz".
                    val full = if (error == DetailError.NoPhone) it.full?.copy(seller = it.full.seller.copy(hasPhone = false)) else it.full
                    it.copy(busy = null, message = error, full = full)
                }
            }
        }
    }

    fun writeMessage() {
        val s = _state.value
        if (s.busy != null) return
        if (!s.signedIn) { _state.update { it.copy(effect = ListingEffect.SignIn) }; return }
        viewModelScope.launch {
            _state.update { it.copy(busy = ContactAction.Chat) }
            try {
                val conversation = api.startConversation(id)
                _state.update { it.copy(busy = null, effect = ListingEffect.OpenChat(conversation.id)) }
            } catch (e: CancellationException) {
                throw e
            } catch (e: Throwable) {
                val error = detailErrorOf(e)
                _state.update { it.copy(busy = null, message = error, effect = if (error == DetailError.SignInNeeded) ListingEffect.SignIn else null) }
            }
        }
    }

    fun effectHandled() = _state.update { it.copy(effect = null) }
    fun messageShown() = _state.update { it.copy(message = null) }

    private companion object {
        const val DRAFT_KEY = "detail_comment_draft"
    }
}
