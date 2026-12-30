package az.sifte.feature.post

import az.sifte.core.ui.nowMillis
import kotlinx.io.files.Path
import kotlinx.io.files.SystemFileSystem
import androidx.lifecycle.SavedStateHandle
import androidx.lifecycle.ViewModel
import androidx.lifecycle.viewModelScope
import az.sifte.core.model.PriceMode
import az.sifte.core.network.AppPrefs
import az.sifte.core.network.AppUpdate
import az.sifte.core.network.AppUpdates
import az.sifte.core.network.SifteJson
import az.sifte.core.ui.LatLng
import kotlinx.coroutines.CancellationException
import kotlinx.coroutines.Job
import kotlinx.coroutines.delay
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.flow.asStateFlow
import kotlinx.coroutines.flow.combine
import kotlinx.coroutines.flow.distinctUntilChanged
import kotlinx.coroutines.flow.map
import kotlinx.coroutines.flow.update
import kotlinx.coroutines.launch
import kotlinx.serialization.Serializable
import kotlin.uuid.ExperimentalUuidApi
import kotlin.uuid.Uuid

/**
 * What survives process death (Android often kills the app while the camera app is open on cheap phones):
 * the step, the draft, the request already [sent] for it, and — once the listing exists — its id and how many photos already reached
 * the server, so a restored wizard never creates the listing twice.
 */
@Serializable
internal data class SavedPost(
    val step: Int,
    val draft: PostDraft,
    val listingId: String? = null,
    val uploaded: Int = 0,
    val sent: CreateListingBody? = null,
)

/** A list that loads from the network: the screen shows a spinner, an error with retry, or the items. */
sealed interface Remote<out T> {
    data object Idle : Remote<Nothing>
    data object Loading : Remote<Nothing>
    data class Failed(val error: PostError) : Remote<Nothing>
    data class Ready<T>(val items: T) : Remote<T>
}

sealed interface SubmitState {
    data object Idle : SubmitState
    data object Creating : SubmitState
    data class Uploading(val done: Int, val total: Int) : SubmitState
    /** [listingId] is set when the listing exists and only photos are left to upload. */
    data class Failed(val error: PostError, val listingId: String?) : SubmitState
    data class Done(val listingId: String) : SubmitState
}

enum class LocationProblem { Disabled, NotFound, OutsideCountry }

data class PostUiState(
    /** 1..4 */
    val step: Int = 1,
    val draft: PostDraft = PostDraft(),
    val lang: String = "az",
    val types: Remote<List<ListingType>> = Remote.Idle,
    /** Photos being downscaled right now. */
    val processingPhotos: Int = 0,
    val photoFailed: Boolean = false,
    val districts: Remote<List<District>> = Remote.Idle,
    val villageSuggestions: List<String> = emptyList(),
    val locating: Boolean = false,
    val locationProblem: LocationProblem? = null,
    /** Bumped when the map must jump: to the GPS point after "Mənim yerim", or to a newly picked district. */
    val mapVersion: Int = 0,
    /** True right after a district was picked by hand: the map shows that district, not the old pin. */
    val mapOnDistrict: Boolean = false,
    /** Where the phone is, found only to centre the map (the pin stays where it was). */
    val gpsFocus: LatLng? = null,
    /** A quiet GPS lookup for an empty map is running (no spinner on screen). */
    val gpsLookup: Boolean = false,
    /** The plot outline cannot be sent (found before sending, or the server's 400 invalid_boundary). */
    val boundaryError: PostError? = null,
    /** The seller tapped once more after the 200th corner. */
    val plotFull: Boolean = false,
    val submit: SubmitState = SubmitState.Idle,
    val currentYear: Int = currentYear(),
) {
    val typeList: List<ListingType> get() = (types as? Remote.Ready)?.items.orEmpty()
    val typesForForm: List<ListingType> get() = PostValidation.typesFor(draft, typeList)
    val detailErrors: Map<PostField, FieldError> get() = PostValidation.details(draft, typesForForm, currentYear)
    val placeErrors: Map<PostField, FieldError> get() = PostValidation.place(draft)
    val busy: Boolean get() = submit is SubmitState.Creating || submit is SubmitState.Uploading

    val canContinue: Boolean
        get() = when (step) {
            1 -> draft.category != null
            2 -> processingPhotos == 0
            3 -> detailErrors.isEmpty() && (!PostValidation.usesTypes(draft) || types is Remote.Ready)
            else -> placeErrors.isEmpty() && detailErrors.isEmpty() && !busy
        }

    companion object { const val STEPS = 4 }
}

/**
 * The request with its clientId. Sent again unchanged after a lost reply it keeps the id, so the listing is not published
 * twice. Anything edited since [sent] gets a new id: the server would answer with the first version and drop the edits.
 */
@OptIn(ExperimentalUuidApi::class)
internal fun CreateListingBody.withClientId(sent: CreateListingBody?): CreateListingBody =
    if (sent?.clientId != null && copy(clientId = sent.clientId) == sent) sent else copy(clientId = Uuid.random().toString())

/** While an update is demanded the draft must also outlive the installation of it. */
internal fun mustOutliveUpdate(update: AppUpdate?, state: PostUiState): Boolean =
    update is AppUpdate.Required && !state.draft.isEmpty && state.submit !is SubmitState.Done

/**
 * One draft across the four steps of "Elan yerləşdir". The draft lives here, so rotation and going
 * back and forth between steps never lose what the seller typed.
 */
class PostViewModel(
    private val api: PostApi,
    private val photos: PhotoProcessor,
    private val location: DeviceLocation,
    private val savedState: SavedStateHandle,
    private val updates: AppUpdates,
    private val prefs: AppPrefs,
) : ViewModel() {

    private val restored: SavedPost? = savedState.get<String>(SAVED_KEY)?.let(::savedPost)

    private val _state = MutableStateFlow(restored?.let(::restoredState) ?: PostUiState())
    val state: StateFlow<PostUiState> = _state.asStateFlow()

    /** Photos of the current listing that already reached the server (the next one to send is at this index). */
    private var uploaded = restored?.takeIf { it.listingId != null }?.uploaded ?: 0
    /** The created listing while its photos upload. */
    private var listingId: String? = restored?.listingId

    /** The last request to create the listing; its reply may have been lost. */
    private var sent: CreateListingBody? = restored?.sent

    private var typesJob: Job? = null
    private var villageJob: Job? = null
    /**
     * Leftovers of an earlier, abandoned draft are removed before new photos are written. A draft restored
     * after process death keeps its photos (and the camera file the camera app may be writing right now).
     */
    private val cleanup: Job = viewModelScope.launch { if (restored == null && !continueAfterUpdate()) photos.clearAll() }

    init {
        if (restored != null) loadLists()
        viewModelScope.launch {
            _state
                .map(::toSave)
                .distinctUntilChanged()
                .collect { savedState[SAVED_KEY] = SifteJson.encodeToString(SavedPost.serializer(), it) }
        }
        viewModelScope.launch {
            cleanup.join()
            combine(updates.state, _state) { update, s -> if (mustOutliveUpdate(update, s)) toSave(s) else null }
                .distinctUntilChanged()
                .collect { kept -> onDisk { setPostDraft(kept?.let { SifteJson.encodeToString(SavedPost.serializer(), it) }) } }
        }
    }

    private fun savedPost(json: String): SavedPost? = runCatching { SifteJson.decodeFromString(SavedPost.serializer(), json) }.getOrNull()

    private fun toSave(s: PostUiState): SavedPost {
        val activeId = when (val submit = s.submit) {
            is SubmitState.Uploading -> listingId
            is SubmitState.Failed -> submit.listingId
            else -> null
        }
        return SavedPost(s.step, s.draft, activeId, if (activeId != null) uploaded else 0, sent)
    }

    private fun loadLists() {
        if (_state.value.draft.category != null) loadTypes()
        if (_state.value.step == 4) loadDistricts()
    }

    /** Goes on with the draft the update screen interrupted; false when there is none. */
    private suspend fun continueAfterUpdate(): Boolean {
        val kept = onDisk { postDraft() }?.let(::savedPost) ?: return false
        if (!_state.value.draft.isEmpty) return false
        listingId = kept.listingId
        uploaded = if (kept.listingId != null) kept.uploaded else 0
        sent = kept.sent
        _state.update { restoredState(kept).copy(lang = it.lang) }
        loadLists()
        return true
    }

    /** A full disk must not close the wizard. */
    private suspend fun <T> onDisk(block: suspend AppPrefs.() -> T): T? = try {
        prefs.block()
    } catch (e: CancellationException) {
        throw e
    } catch (_: Exception) {
        null
    }

    private fun restoredState(saved: SavedPost): PostUiState {
        val id = saved.listingId
        // Without a listing, drop photos whose cache file the system already removed; with one, the
        // upload loop skips missing files so the "already uploaded" index stays right.
        val here = saved.draft.copy(photos = saved.draft.photos.map(photos::relocated))
        val draft = if (id == null) here.copy(photos = here.photos.filter { isFile(it.path) }) else here
        return PostUiState(
            // A price an older version accepted ("10,") is corrected where its message shows, not behind a dead button.
            step = saved.step.coerceIn(1, if (id == null && PostValidation.priceUnreadable(draft)) 3 else PostUiState.STEPS),
            draft = draft,
            submit = if (id != null) SubmitState.Failed(PostError.Interrupted, id) else SubmitState.Idle,
        )
    }

    private fun draft(change: (PostDraft) -> PostDraft) = _state.update { it.copy(draft = change(it.draft)) }

    fun setLanguage(lang: String) {
        val normalized = if (lang == "ru") "ru" else "az"
        val before = _state.value.lang
        _state.update { it.copy(lang = normalized) }
        // District names come translated from the server.
        if (before != normalized && _state.value.districts !is Remote.Idle) loadDistricts()
    }

    // ---- Navigation between steps ----

    fun next() {
        val s = _state.value
        if (!s.canContinue) return
        if (s.step < PostUiState.STEPS) {
            _state.update { it.copy(step = it.step + 1) }
            if (s.step + 1 == 4 && _state.value.districts !is Remote.Ready) loadDistricts()
        } else submit()
    }

    /** Returns false when already on the first step (the screen then asks before leaving). */
    fun back(): Boolean {
        val s = _state.value
        if (s.busy) return true
        if (s.step <= 1) return false
        _state.update { it.copy(step = it.step - 1, submit = if (it.submit is SubmitState.Failed && it.submit.listingId == null) SubmitState.Idle else it.submit) }
        return true
    }

    // ---- Step 1 ----

    fun selectCategory(category: PostCategory) {
        val changed = _state.value.draft.category != category
        draft { it.withCategory(category) }
        if (changed || _state.value.types !is Remote.Ready) loadTypes()
    }

    fun selectDealType(dealType: DealType) = draft {
        val category = it.category
        it.copy(
            dealType = dealType,
            unit = if (category == PostCategory.Machinery) PostDraft.defaultUnit(PostCategory.Machinery, dealType) else it.unit,
            withDriver = if (dealType == DealType.Sale) false else it.withDriver,
        )
    }

    fun loadTypes() {
        val category = _state.value.draft.category ?: return
        typesJob?.cancel()
        _state.update { it.copy(types = Remote.Loading) }
        typesJob = viewModelScope.launch {
            val result: Remote<List<ListingType>> = try {
                Remote.Ready(api.listingTypes(category))
            } catch (e: CancellationException) {
                throw e
            } catch (e: Exception) {
                Remote.Failed(postErrorOf(e))
            }
            _state.update { it.copy(types = result) }
        }
    }

    // ---- Step 2: photos ----

    fun addPhotos(uris: List<String>) {
        val room = PostLimits.MAX_PHOTOS - _state.value.draft.photos.size - _state.value.processingPhotos
        val take = uris.take(room.coerceAtLeast(0))
        if (take.isEmpty()) return
        _state.update { it.copy(processingPhotos = it.processingPhotos + take.size, photoFailed = false) }
        viewModelScope.launch {
            cleanup.join()
            take.forEach { uri ->
                val photo = photos.prepare(uri)
                if (photo != null) photos.deleteOriginal(uri)
                _state.update {
                    it.copy(
                        processingPhotos = (it.processingPhotos - 1).coerceAtLeast(0),
                        photoFailed = it.photoFailed || photo == null,
                        draft = if (photo != null && it.draft.photos.size < PostLimits.MAX_PHOTOS) it.draft.copy(photos = it.draft.photos + photo) else it.draft,
                    )
                }
            }
        }
    }

    fun removePhoto(id: String) {
        val photo = _state.value.draft.photos.firstOrNull { it.id == id } ?: return
        draft { it.copy(photos = it.photos - photo) }
        photos.delete(photo)
    }

    /** [delta] -1 moves the photo left (towards "Əsas şəkil"), +1 right. */
    fun movePhoto(id: String, delta: Int) = draft {
        val list = it.photos.toMutableList()
        val from = list.indexOfFirst { p -> p.id == id }
        val to = from + delta
        if (from < 0 || to !in list.indices) return@draft it
        list.add(to, list.removeAt(from))
        it.copy(photos = list)
    }

    fun dismissPhotoError() = _state.update { it.copy(photoFailed = false) }

    // ---- Step 3: details ----

    fun selectType(id: Int) = draft { it.copy(typeId = id) }
    fun setOtherText(v: String) = draft { it.copy(otherText = v.take(PostLimits.OTHER_TEXT_MAX)) }
    fun setTitle(v: String) = draft { it.copy(title = v.replace('\n', ' ').take(PostLimits.TITLE_MAX)) }
    fun setDescription(v: String) = draft { it.copy(description = v.take(PostLimits.DESCRIPTION_MAX)) }
    fun setPrice(v: String) = draft { it.copy(priceText = sanitizeDecimalInput(v)) }
    fun setQuantity(v: String) = draft { it.copy(quantityText = sanitizeDecimalInput(v)) }
    fun setAnimalCount(v: String) = draft { it.copy(quantityText = sanitizeWholeInput(v, 6)) }
    fun setPriceMode(mode: PriceMode) = draft { it.copy(priceMode = mode) }
    fun setUnit(unit: PostUnit) = draft { it.copy(unit = unit) }
    fun toggleLandFeature(f: LandFeature) = draft { it.copy(landFeatures = if (f in it.landFeatures) it.landFeatures - f else it.landFeatures + f) }

    fun setMarketKind(kind: MarketKind) = draft {
        if (it.marketKind == kind) it
        else it.copy(
            marketKind = kind,
            typeId = null,
            otherText = "",
            quantityText = "",
            unit = if (kind == MarketKind.Animal) PostUnit.Bas else PostUnit.Kq,
        )
    }
    fun setProductName(v: String) = draft { it.copy(productName = v.take(PostLimits.PRODUCT_NAME_MAX)) }
    fun setWholesale(v: Boolean) = draft { it.copy(wholesale = v) }
    fun setMinOrder(v: String) = draft { it.copy(minOrder = v.take(PostLimits.MIN_ORDER_MAX)) }
    fun setDelivery(v: Boolean) = draft { it.copy(delivery = v) }
    fun setBreed(v: String) = draft { it.copy(breed = v.take(PostLimits.BREED_MAX)) }
    fun setAgeMonths(v: String) = draft { it.copy(ageMonthsText = sanitizeWholeInput(v, 4)) }
    fun setSex(v: AnimalSex) = draft { it.copy(sex = if (it.sex == v) null else v) }
    fun setWeightKg(v: String) = draft { it.copy(weightKgText = sanitizeWholeInput(v, 6)) }
    fun setVaccinated(v: Boolean) = draft { it.copy(vaccinated = v) }

    fun setBrand(v: String) = draft { it.copy(brand = v.take(PostLimits.BRAND_MAX)) }
    fun setModel(v: String) = draft { it.copy(model = v.take(PostLimits.MODEL_MAX)) }
    fun setYear(v: String) = draft { it.copy(yearText = sanitizeWholeInput(v, 4)) }
    fun setCondition(v: MachineryCondition) = draft { it.copy(condition = if (it.condition == v) null else v) }
    fun setEngineHours(v: String) = draft { it.copy(engineHoursText = sanitizeWholeInput(v, 7)) }
    fun setWithDriver(v: Boolean) = draft { it.copy(withDriver = v) }
    fun setOwnEquipment(v: Boolean) = draft { it.copy(ownEquipment = v) }
    fun setNegotiable(v: Boolean) = draft { it.copy(negotiable = v) }

    // ---- Step 4: place ----

    fun loadDistricts() {
        val lang = _state.value.lang
        _state.update { it.copy(districts = Remote.Loading) }
        viewModelScope.launch {
            val result: Remote<List<District>> = try {
                Remote.Ready(api.districts(lang))
            } catch (e: CancellationException) {
                throw e
            } catch (e: Exception) {
                Remote.Failed(postErrorOf(e))
            }
            _state.update { it.copy(districts = result) }
        }
    }

    /** [centerMap]: move the map to the district so the seller can tap the plot (not after "Mənim yerim", which set its own point). */
    fun selectDistrict(district: District, centerMap: Boolean = true) {
        val changed = _state.value.draft.district?.id != district.id
        draft { it.copy(district = district, village = if (changed) "" else it.village) }
        _state.update {
            if (centerMap && district.center != null) {
                it.copy(villageSuggestions = emptyList(), mapOnDistrict = true, mapVersion = it.mapVersion + 1, gpsFocus = null)
            } else {
                it.copy(villageSuggestions = emptyList())
            }
        }
        if (changed) searchVillages("")
    }

    fun setVillage(v: String) {
        draft { it.copy(village = v.take(PostLimits.VILLAGE_MAX)) }
        searchVillages(v)
    }

    fun pickVillage(name: String) {
        villageJob?.cancel()
        draft { it.copy(village = name.take(PostLimits.VILLAGE_MAX)) }
        _state.update { it.copy(villageSuggestions = emptyList()) }
    }

    private fun searchVillages(query: String) {
        val district = _state.value.draft.district ?: return
        val lang = _state.value.lang
        villageJob?.cancel()
        villageJob = viewModelScope.launch {
            delay(300)
            val names = runCatching { api.villages(district.id, query, lang) }.getOrElse { e -> if (e is CancellationException) throw e else emptyList() }
            // Hide the list once the typed text already is a village name.
            _state.update { s -> s.copy(villageSuggestions = names.filterNot { n -> n.equals(s.draft.village.trim(), ignoreCase = true) }.take(8)) }
        }
    }

    fun pickPoint(point: LatLng) {
        if (!PostValidation.insideAzerbaijan(point.lat, point.lng)) {
            _state.update { it.copy(locationProblem = LocationProblem.OutsideCountry) }
            return
        }
        draft { it.copy(point = point, pointFromPhone = false) }
        _state.update { it.copy(locationProblem = null, mapOnDistrict = false, gpsFocus = null) }
    }

    fun hasLocationPermission(): Boolean = location.hasPermission()

    /** Called after the location permission was granted. */
    fun locateMe() {
        if (_state.value.locating) return
        if (!location.isEnabled()) { _state.update { it.copy(locationProblem = LocationProblem.Disabled) }; return }
        _state.update { it.copy(locating = true, locationProblem = null) }
        viewModelScope.launch {
            val here = runCatching { location.current() }.getOrElse { e -> if (e is CancellationException) throw e else null }
            when {
                here == null -> _state.update { it.copy(locating = false, locationProblem = LocationProblem.NotFound) }
                !PostValidation.insideAzerbaijan(here.lat, here.lng) -> _state.update { it.copy(locating = false, locationProblem = LocationProblem.OutsideCountry) }
                else -> {
                    draft { it.copy(point = pinFor(it.category, here), pointFromPhone = true) }
                    _state.update { it.copy(mapVersion = it.mapVersion + 1, mapOnDistrict = false, gpsFocus = null) }
                    val district = runCatching { api.reverse(here.lat, here.lng, _state.value.lang) }.getOrElse { e -> if (e is CancellationException) throw e else null }
                    _state.update { it.copy(locating = false) }
                    if (district != null) selectDistrict(district, centerMap = false)
                }
            }
        }
    }

    fun dismissLocationProblem() = _state.update { it.copy(locationProblem = null) }

    /**
     * Centres the map on the phone's position without moving the pin (used while drawing the plot).
     * [quiet]: a map opened with nothing to show (no plot, pin or district) looks for the phone by itself:
     * no spinner, no error, and nothing happens if the seller set a place in the meantime.
     */
    fun centerOnMe(quiet: Boolean = false) {
        if (_state.value.locating || (quiet && _state.value.gpsLookup)) return
        if (quiet && (!location.hasPermission() || !location.isEnabled())) return
        if (!location.isEnabled()) { _state.update { it.copy(locationProblem = LocationProblem.Disabled) }; return }
        _state.update { if (quiet) it.copy(gpsLookup = true) else it.copy(locating = true, locationProblem = null) }
        viewModelScope.launch {
            val here = runCatching { location.current() }.getOrElse { e -> if (e is CancellationException) throw e else null }
            _state.update {
                when {
                    quiet -> if (here != null && !it.draft.hasPlace && PostValidation.insideAzerbaijan(here.lat, here.lng)) {
                        it.copy(gpsLookup = false, gpsFocus = here)
                    } else it.copy(gpsLookup = false)
                    here == null -> it.copy(locating = false, locationProblem = LocationProblem.NotFound)
                    !PostValidation.insideAzerbaijan(here.lat, here.lng) -> it.copy(locating = false, locationProblem = LocationProblem.OutsideCountry)
                    else -> it.copy(locating = false, gpsFocus = here, mapOnDistrict = false)
                }
            }
        }
    }

    /**
     * The full-screen map was closed: the small map jumps to what was set there. The phone's position stays
     * the focus only while nothing else (plot, pin, district) is set.
     */
    fun mapEdited() = _state.update {
        it.copy(mapVersion = it.mapVersion + 1, mapOnDistrict = false, gpsFocus = if (it.draft.hasPlace) null else it.gpsFocus)
    }

    // ---- Step 4: land plot outline ----

    /** One more corner of the plot. Repeated taps on the same spot are ignored; at most 200 corners. */
    fun addCorner(point: LatLng) {
        if (!PlotGeometry.inside(point)) {
            _state.update { it.copy(locationProblem = LocationProblem.OutsideCountry) }
            return
        }
        val corners = _state.value.draft.boundary
        if (corners.lastOrNull() == point) return
        if (corners.size >= PlotGeometry.MAX_POINTS) {
            _state.update { it.copy(plotFull = true) }
            return
        }
        draft { it.copy(boundary = it.boundary + point) }
        _state.update { it.copy(locationProblem = null, boundaryError = null, mapOnDistrict = false, gpsFocus = null) }
    }

    fun undoCorner() {
        draft { it.copy(boundary = it.boundary.dropLast(1)) }
        _state.update { it.copy(boundaryError = null, plotFull = false) }
    }

    fun clearCorners() {
        draft { it.copy(boundary = emptyList()) }
        _state.update { it.copy(boundaryError = null, plotFull = false) }
    }

    // ---- Submit ----

    /** Creates the listing, then uploads the photos one by one. After a failure it resumes where it stopped. */
    fun submit() {
        val s = _state.value
        if (s.busy || s.submit is SubmitState.Done) return
        val existingId = (s.submit as? SubmitState.Failed)?.listingId
        // A started but unusable plot outline is fixed on the map first instead of being dropped silently.
        val plotProblem = s.draft.boundaryProblem
        if (existingId == null && plotProblem != null) {
            backToPlot(plotProblem.toPostError())
            return
        }
        viewModelScope.launch {
            val id = existingId ?: run {
                val body = PostValidation.buildRequest(s.draft, s.typesForForm, s.currentYear)?.withClientId(sent)
                if (body == null) { _state.update { it.copy(submit = SubmitState.Failed(PostError.Validation, null)) }; return@launch }
                sent = body
                _state.update { it.copy(submit = SubmitState.Creating) }
                try {
                    api.create(body).id
                } catch (e: CancellationException) {
                    throw e
                } catch (e: Exception) {
                    val error = postErrorOf(e)
                    if (error.isBoundary) backToPlot(error)
                    else _state.update { it.copy(submit = SubmitState.Failed(error, null)) }
                    return@launch
                }
            }
            if (existingId == null) uploaded = 0
            listingId = id
            uploadFrom(id)
        }
    }

    /** Step 4 with the plot error shown next to the map (no dialog: "retry" would fail the same way). */
    private fun backToPlot(error: PostError) = _state.update {
        it.copy(step = 4, submit = SubmitState.Idle, boundaryError = error, mapVersion = it.mapVersion + 1, mapOnDistrict = false)
    }

    private suspend fun uploadFrom(id: String) {
        val list = _state.value.draft.photos
        while (uploaded < list.size) {
            _state.update { it.copy(submit = SubmitState.Uploading(uploaded, list.size)) }
            val path = list[uploaded].path
            // The system may clear the cache while the app sits in the background; skip what is gone.
            if (!isFile(path)) { uploaded++; continue }
            try {
                api.uploadPhoto(id, path)
                uploaded++
            } catch (e: CancellationException) {
                throw e
            } catch (e: Exception) {
                when (val error = postErrorOf(e)) {
                    // This one photo is unusable: retrying it would fail forever, so move on to the next.
                    PostError.ImageUnreadable, PostError.FileTooLarge -> { uploaded++ }
                    // The listing already holds 10 photos (an earlier attempt got through): nothing left to send.
                    PostError.TooManyPhotos -> { uploaded = list.size }
                    else -> {
                        _state.update { it.copy(submit = SubmitState.Failed(error, id)) }
                        return
                    }
                }
            }
        }
        _state.update { it.copy(submit = SubmitState.Done(id)) }
        photos.clearAllInBackground()
    }

    /** After a photo failed: keep the listing and finish without the remaining photos. */
    fun finishWithoutPhotos() {
        val failed = _state.value.submit as? SubmitState.Failed ?: return
        val id = failed.listingId ?: return
        _state.update { it.copy(submit = SubmitState.Done(id)) }
        photos.clearAllInBackground()
    }

    fun dismissSubmitError() = _state.update {
        val f = it.submit as? SubmitState.Failed
        // Once the listing exists the error stays, so the seller can retry the photos or skip them.
        if (f != null && f.listingId == null) it.copy(submit = SubmitState.Idle) else it
    }

    /**
     * The seller goes to sign in again after a "signed out" error. When they come back the dialog must offer
     * "Yenidən cəhd et" rather than the sign-in button again.
     */
    fun onSignInRequested() = _state.update {
        val f = it.submit as? SubmitState.Failed ?: return@update it
        it.copy(submit = if (f.listingId != null) SubmitState.Failed(PostError.Interrupted, f.listingId) else SubmitState.Idle)
    }

    /** The draft is being thrown away: delete its cached photos (outlives this view model, which is cleared next). */
    fun discard() {
        photos.clearAllInBackground()
    }

    private companion object {
        const val SAVED_KEY = "post_wizard"
    }
}

private fun isFile(path: String): Boolean = runCatching { SystemFileSystem.metadataOrNull(Path(path))?.isRegularFile == true }.getOrDefault(false)

/** Only used to refuse machinery "from the future", so the average year length is close enough. */
private fun currentYear(): Int = 1970 + (nowMillis() / 31_556_952_000L).toInt()
