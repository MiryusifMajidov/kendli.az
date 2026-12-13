package az.kendli.feature.profile

import androidx.lifecycle.SavedStateHandle
import androidx.lifecycle.ViewModel
import androidx.lifecycle.viewModelScope
import androidx.navigation.toRoute
import az.kendli.core.navigation.EditListingRoute
import az.kendli.core.model.PriceMode
import az.kendli.core.model.PriceResult
import az.kendli.core.model.derivePrice
import kotlinx.coroutines.CancellationException
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.flow.asStateFlow
import kotlinx.coroutines.flow.update
import kotlinx.coroutines.launch

data class EditListingUiState(
    val loading: Boolean = true,
    val loadError: ProfileError? = null,
    val original: FullListing? = null,
    val form: EditForm? = null,
    /** Set after the user pressed save once, so field errors show only then. */
    val triedSave: Boolean = false,
    val saving: Boolean = false,
    val saveError: ProfileError? = null,
    val saved: Boolean = false,
    val nothingChanged: Boolean = false,
) {
    val quantity: Double? get() = quantityOf(original?.quantity)
    val showUnitMode: Boolean get() = hasUnitPrice(original?.unit, quantity)

    /** Live total + unit price for what is typed now. */
    val preview: PriceResult? get() {
        val f = form ?: return null
        val amount = parseManatToQ(f.priceText) ?: return null
        return derivePrice(f.priceMode, amount, quantity ?: 1.0)
    }

    val plan: EditPlan? get() {
        val o = original ?: return null
        val f = form ?: return null
        return planEdit(o, f)
    }

    val needsReview: Boolean get() {
        val o = original ?: return false
        val f = form ?: return false
        return editNeedsReview(o, f)
    }

    val textLocked: Boolean get() = original?.let { ListingStatus.of(it.status) == ListingStatus.Sold } == true
}

/**
 * The route argument and the typed form live in [savedState], so a rotation or the system killing the app
 * (e.g. while the user looks something up elsewhere) does not throw away what was typed.
 */
class EditListingViewModel(private val savedState: SavedStateHandle, private val api: ProfileApi) : ViewModel() {
    private val listingId: String = savedState.toRoute<EditListingRoute>().listingId
    private val _state = MutableStateFlow(EditListingUiState())
    val state: StateFlow<EditListingUiState> = _state.asStateFlow()

    init { load() }

    fun load() {
        _state.update { it.copy(loading = true, loadError = null) }
        viewModelScope.launch {
            try {
                val res = api.fullListing(listingId)
                if (!res.isOwner) {
                    _state.update { it.copy(loading = false, loadError = ProfileError.NotOwner) }
                    return@launch
                }
                val form = _state.value.form ?: restoreForm() ?: initialForm(res.listing)
                _state.update { it.copy(loading = false, original = res.listing, form = form) }
            } catch (e: CancellationException) {
                throw e
            } catch (e: Exception) {
                _state.update { it.copy(loading = false, loadError = profileErrorOf(e)) }
            }
        }
    }

    private fun edit(change: (EditForm) -> EditForm) {
        _state.update { s -> s.copy(form = s.form?.let(change), saveError = null, nothingChanged = false) }
        _state.value.form?.let(::persistForm)
    }

    private fun persistForm(f: EditForm) {
        savedState[KEY_TITLE] = f.title
        savedState[KEY_DESCRIPTION] = f.description
        savedState[KEY_PRICE] = f.priceText
        savedState[KEY_MODE] = f.priceMode.name
        savedState[KEY_DEAL] = f.dealType
    }

    /** The form as it was before the process was recreated, or null when nothing was typed yet. */
    private fun restoreForm(): EditForm? {
        val title = savedState.get<String>(KEY_TITLE) ?: return null
        return EditForm(
            title = title,
            description = savedState.get<String>(KEY_DESCRIPTION).orEmpty(),
            priceText = savedState.get<String>(KEY_PRICE).orEmpty(),
            priceMode = PriceMode.entries.firstOrNull { it.name == savedState.get<String>(KEY_MODE) } ?: PriceMode.Total,
            dealType = savedState.get<String>(KEY_DEAL) ?: "sale",
        )
    }

    private companion object {
        const val KEY_TITLE = "edit_title"
        const val KEY_DESCRIPTION = "edit_description"
        const val KEY_PRICE = "edit_price"
        const val KEY_MODE = "edit_price_mode"
        const val KEY_DEAL = "edit_deal"
    }

    fun onTitle(v: String) = edit { it.copy(title = v.take(TITLE_MAX)) }
    fun onDescription(v: String) = edit { it.copy(description = v.take(DESCRIPTION_MAX)) }
    fun onPrice(v: String) = edit { it.copy(priceText = v.filter { c -> c.isDigit() || c == ',' || c == '.' || c == ' ' }.take(16)) }
    fun onDealType(v: String) = edit { it.copy(dealType = v) }

    /** Switching between total and unit price converts what is typed, so the meaning stays the same. */
    fun onPriceMode(mode: PriceMode) {
        val s = _state.value
        val f = s.form ?: return
        if (f.priceMode == mode) return
        val converted = s.preview?.let { formatQForInput(if (mode == PriceMode.Unit) it.unitQ else it.totalQ) } ?: f.priceText
        edit { it.copy(priceMode = mode, priceText = converted) }
    }

    fun save() {
        val s = _state.value
        if (s.saving) return
        when (val plan = s.plan ?: return) {
            is EditPlan.Invalid -> _state.update { it.copy(triedSave = true) }
            EditPlan.NothingChanged -> _state.update { it.copy(triedSave = true, nothingChanged = true) }
            is EditPlan.Send -> {
                _state.update { it.copy(triedSave = true, saving = true, saveError = null) }
                viewModelScope.launch {
                    try {
                        api.editListing(listingId, plan.body)
                        _state.update { it.copy(saving = false, saved = true) }
                    } catch (e: CancellationException) {
                        throw e
                    } catch (e: Exception) {
                        _state.update { it.copy(saving = false, saveError = profileErrorOf(e)) }
                    }
                }
            }
        }
    }
}
