package az.sifte.feature.profile

import androidx.lifecycle.ViewModel
import androidx.lifecycle.viewModelScope
import az.sifte.core.model.isVerified
import az.sifte.core.network.SessionManager
import kotlinx.coroutines.CancellationException
import kotlinx.coroutines.Job
import kotlinx.coroutines.async
import kotlinx.coroutines.awaitAll
import kotlinx.coroutines.coroutineScope
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.flow.asStateFlow
import kotlinx.coroutines.flow.update
import kotlinx.coroutines.launch
import kotlinx.coroutines.sync.Semaphore
import kotlinx.coroutines.sync.withPermit

/** Sums shown in the four tiles; null while they are still being counted. */
data class ProfileTotals(val listings: Int, val views: Int, val likes: Int?, val calls: Int?)

/** A short message shown once at the bottom of the screen. */
sealed interface ProfileNotice {
    data class Failed(val error: ProfileError) : ProfileNotice
    data object MarkedSold : ProfileNotice
    data object Deleted : ProfileNotice
    data object NameSaved : ProfileNotice
    data object AvatarSaved : ProfileNotice
}

data class ProfileUiState(
    /** null until the stored session was read. */
    val signedIn: Boolean? = null,
    val loading: Boolean = false,
    val error: ProfileError? = null,
    val me: Me? = null,
    val verification: VerificationStatus? = null,
    val totals: ProfileTotals? = null,
    val filter: ListingStatus = ListingStatus.Active,
    val listings: List<MyListing> = emptyList(),
    val listingsLoading: Boolean = false,
    val listingsError: ProfileError? = null,
    val nextCursor: String? = null,
    val loadingMore: Boolean = false,
    /** Phone + WhatsApp taps per listing id, filled in after the list loads. */
    val callsById: Map<String, Int> = emptyMap(),
    val busyListingId: String? = null,
    val savingName: Boolean = false,
    val uploadingAvatar: Boolean = false,
    val notice: ProfileNotice? = null,
    /** Pull to refresh is running. */
    val refreshing: Boolean = false,
) {
    val isVerified: Boolean get() = isVerified(me?.verifiedLevel ?: 0)
}

class ProfileViewModel(
    private val api: ProfileApi,
    private val session: SessionManager,
) : ViewModel() {

    private val _state = MutableStateFlow(ProfileUiState())
    val state: StateFlow<ProfileUiState> = _state.asStateFlow()

    private var listJob: Job? = null
    private var totalsJob: Job? = null
    private val statsLimiter = Semaphore(4)

    init {
        viewModelScope.launch {
            session.signedIn.collect { signedIn ->
                _state.update { ProfileUiState(signedIn = signedIn, filter = it.filter) }
                if (signedIn == true) load()
            }
        }
    }

    fun retry() = load()

    /**
     * Called each time the screen comes back (after posting, editing, promoting, marking sold, or the app
     * returning to the foreground): reloads stats and my listings quietly, keeping the old ones on screen.
     */
    fun refreshQuietly() {
        val s = _state.value
        if (s.signedIn != true || s.loading || s.me == null) return
        viewModelScope.launch { reloadKeepingScreen() }
    }

    /** Pull to refresh: the same reload, with the green indicator until my listings are back. */
    fun refresh() {
        val s = _state.value
        if (s.signedIn != true || s.loading || s.refreshing) return
        if (s.me == null) {
            load()
            return
        }
        _state.update { it.copy(refreshing = true) }
        viewModelScope.launch {
            try {
                reloadKeepingScreen()
            } finally {
                _state.update { it.copy(refreshing = false) }
            }
        }
    }

    private suspend fun reloadKeepingScreen() {
        runCatching { api.me() }.onSuccess { me -> _state.update { it.copy(me = me) } }
        runCatching { api.verification() }.onSuccess { v -> _state.update { it.copy(verification = v) } }
        loadListings(reset = true, quiet = true)
        loadTotals()
        listJob?.join()
    }

    private fun load() {
        _state.update { it.copy(loading = true, error = null) }
        viewModelScope.launch {
            try {
                val me = api.me()
                _state.update { it.copy(me = me, loading = false) }
            } catch (e: CancellationException) {
                throw e
            } catch (e: Exception) {
                val err = profileErrorOf(e)
                _state.update { it.copy(loading = false, error = err) }
                if (err == ProfileError.SessionGone) session.signOut()
                return@launch
            }
            // Secondary data: the screen works without it.
            runCatching { api.verification() }.onSuccess { v -> _state.update { it.copy(verification = v) } }
            loadListings(reset = true)
            loadTotals()
        }
    }

    fun selectFilter(filter: ListingStatus) {
        if (filter == _state.value.filter && _state.value.listings.isNotEmpty()) return
        _state.update { it.copy(filter = filter) }
        loadListings(reset = true)
    }

    fun loadMore() {
        val s = _state.value
        if (s.nextCursor == null || s.loadingMore || s.listingsLoading) return
        loadListings(reset = false)
    }

    fun retryListings() = loadListings(reset = true)

    private fun loadListings(reset: Boolean, quiet: Boolean = false) {
        listJob?.cancel()
        val filter = _state.value.filter
        val cursor = if (reset) null else _state.value.nextCursor
        _state.update {
            if (reset) it.copy(listingsLoading = !quiet || it.listings.isEmpty(), listingsError = null)
            else it.copy(loadingMore = true)
        }
        listJob = viewModelScope.launch {
            try {
                val page = api.myListings(filter.api, cursor)
                _state.update {
                    it.copy(
                        listings = if (reset) page.items else it.listings + page.items,
                        nextCursor = page.nextCursor,
                        listingsLoading = false,
                        loadingMore = false,
                    )
                }
                fillCalls(page.items)
            } catch (e: CancellationException) {
                throw e
            } catch (e: Exception) {
                _state.update {
                    if (reset && !quiet) it.copy(listingsLoading = false, listingsError = profileErrorOf(e))
                    else it.copy(listingsLoading = false, loadingMore = false, notice = ProfileNotice.Failed(profileErrorOf(e)))
                }
            }
        }
    }

    /** Per-row call counts come from each listing's stats; failures simply leave the number out. */
    private suspend fun fillCalls(items: List<MyListing>) = coroutineScope {
        items.map { item ->
            async {
                statsLimiter.withPermit { runCatching { item.id to api.listingStats(item.id).totals.calls }.getOrNull() }
            }
        }.awaitAll().filterNotNull().let { pairs ->
            if (pairs.isNotEmpty()) _state.update { it.copy(callsById = it.callsById + pairs) }
        }
    }

    /** Tiles: listings and views come with /me; likes and calls are summed over the active listings. */
    private fun loadTotals() {
        totalsJob?.cancel()
        val me = _state.value.me ?: return
        _state.update { it.copy(totals = ProfileTotals(me.counts.activeListings, me.counts.totalViews, it.totals?.likes, it.totals?.calls)) }
        totalsJob = viewModelScope.launch {
            val active = runCatching { api.myListings(ListingStatus.Active.api, limit = 50).items }.getOrNull() ?: return@launch
            val perListing = coroutineScope {
                active.map { l ->
                    async {
                        statsLimiter.withPermit {
                            val calls = runCatching { api.listingStats(l.id).totals.calls }.getOrNull()
                            val likes = runCatching { api.engagement(l.id).likes }.getOrNull()
                            Triple(l.id, calls, likes)
                        }
                    }
                }.awaitAll()
            }
            val calls = perListing.mapNotNull { it.second }
            val likes = perListing.mapNotNull { it.third }
            _state.update { s ->
                s.copy(
                    totals = s.totals?.copy(likes = likes.sum(), calls = calls.sum()),
                    callsById = s.callsById + perListing.mapNotNull { (id, c, _) -> c?.let { id to it } },
                )
            }
        }
    }

    fun markSold(id: String) = listingAction(id, ProfileNotice.MarkedSold) { api.markSold(id) }

    fun delete(id: String) = listingAction(id, ProfileNotice.Deleted) { api.archive(id) }

    private fun listingAction(id: String, success: ProfileNotice, call: suspend () -> Unit) {
        if (_state.value.busyListingId != null) return
        _state.update { it.copy(busyListingId = id) }
        viewModelScope.launch {
            try {
                call()
                // Both actions move the listing out of the current chip.
                _state.update { s -> s.copy(busyListingId = null, listings = s.listings.filterNot { it.id == id }, notice = success) }
                runCatching { api.me() }.onSuccess { me -> _state.update { it.copy(me = me) } }
                loadTotals()
            } catch (e: CancellationException) {
                throw e
            } catch (e: Exception) {
                _state.update { it.copy(busyListingId = null, notice = ProfileNotice.Failed(profileErrorOf(e))) }
            }
        }
    }

    fun saveName(name: String) {
        val clean = name.trim()
        if (clean.isEmpty() || clean.length > NAME_MAX || _state.value.savingName) return
        _state.update { it.copy(savingName = true) }
        viewModelScope.launch {
            try {
                val wasVerified = _state.value.isVerified
                val me = api.updateMe(UpdateMeBody(name = clean))
                _state.update { it.copy(me = me, savingName = false, notice = ProfileNotice.NameSaved) }
                // A new name ends the ID check, so the steps to the mark show again.
                if (wasVerified) runCatching { api.verification() }.onSuccess { v -> _state.update { it.copy(verification = v) } }
            } catch (e: CancellationException) {
                throw e
            } catch (e: Exception) {
                _state.update { it.copy(savingName = false, notice = ProfileNotice.Failed(profileErrorOf(e))) }
            }
        }
    }

    /** [readJpeg] reads and shrinks the picked photo off the main thread. */
    fun uploadAvatar(readJpeg: suspend () -> ByteArray) {
        if (_state.value.uploadingAvatar) return
        _state.update { it.copy(uploadingAvatar = true) }
        viewModelScope.launch {
            val bytes = try {
                readJpeg()
            } catch (e: CancellationException) {
                throw e
            } catch (e: Exception) {
                _state.update { it.copy(uploadingAvatar = false, notice = ProfileNotice.Failed(ProfileError.ImageType)) }
                return@launch
            }
            try {
                val res = api.uploadAvatar(bytes)
                _state.update { it.copy(uploadingAvatar = false, me = it.me?.copy(avatarUrl = res.avatarUrl), notice = ProfileNotice.AvatarSaved) }
            } catch (e: CancellationException) {
                throw e
            } catch (e: Exception) {
                _state.update { it.copy(uploadingAvatar = false, notice = ProfileNotice.Failed(profileErrorOf(e))) }
            }
        }
    }

    fun signOut() {
        viewModelScope.launch { session.signOut { api.logout(it) } }
    }

    fun noticeShown() = _state.update { it.copy(notice = null) }

    companion object {
        const val NAME_MAX = 80
    }
}
