package az.kendli.feature.profile

import androidx.lifecycle.SavedStateHandle
import androidx.lifecycle.ViewModel
import androidx.lifecycle.viewModelScope
import androidx.navigation.toRoute
import az.kendli.core.navigation.PromoteRoute
import kotlinx.coroutines.CancellationException
import kotlinx.coroutines.async
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.flow.asStateFlow
import kotlinx.coroutines.flow.update
import kotlinx.coroutines.launch

/** Where the purchase is. */
sealed interface PromotePhase {
    data object Choosing : PromotePhase
    data object Paying : PromotePhase
    /** The bank page was opened; the user comes back and taps "Yoxla". */
    data class AwaitingPayment(val paymentId: String, val checkoutUrl: String, val stillWaiting: Boolean = false) : PromotePhase
    data class Done(val type: String) : PromotePhase
}

data class PromoteUiState(
    val loading: Boolean = true,
    val loadError: ProfileError? = null,
    val listing: FullListing? = null,
    val prices: List<PromotionPrice> = emptyList(),
    val selected: String? = null,
    val phase: PromotePhase = PromotePhase.Choosing,
    val checking: Boolean = false,
    val error: ProfileError? = null,
    /** One-shot: the screen opens this URL in the browser, then calls [PromoteViewModel.checkoutOpened]. */
    val openUrl: String? = null,
) {
    val selectedPrice: PromotionPrice? get() = prices.firstOrNull { it.type == selected }
    val listingActive: Boolean get() = listing?.let { ListingStatus.of(it.status) == ListingStatus.Active } ?: true
}

/**
 * İrəli çək / VIP: GET /promotions/prices, POST /listings/:id/promotions. The test provider is confirmed at
 * once through its own endpoint; a real provider sends the user to its checkout page.
 */
class PromoteViewModel(
    private val savedState: SavedStateHandle,
    private val api: ProfileApi,
    private val absoluteUrl: (String) -> String,
) : ViewModel() {
    private val listingId: String = savedState.toRoute<PromoteRoute>().listingId

    /**
     * While the bank page is open Android may kill the app. The payment being waited for is kept in
     * [savedState], so on return the screen checks it instead of offering to pay a second time.
     */
    private val _state = MutableStateFlow(
        PromoteUiState(
            selected = savedState.get<String>(KEY_SELECTED),
            phase = savedState.get<String>(KEY_PAYMENT_ID)?.let { id ->
                savedState.get<String>(KEY_CHECKOUT_URL)?.let { url -> PromotePhase.AwaitingPayment(id, url) }
            } ?: PromotePhase.Choosing,
        ),
    )
    val state: StateFlow<PromoteUiState> = _state.asStateFlow()

    init {
        load()
        viewModelScope.launch {
            _state.collect { s ->
                savedState[KEY_SELECTED] = s.selected
                val waiting = s.phase as? PromotePhase.AwaitingPayment
                savedState[KEY_PAYMENT_ID] = waiting?.paymentId
                savedState[KEY_CHECKOUT_URL] = waiting?.checkoutUrl
            }
        }
    }

    fun load() {
        _state.update { it.copy(loading = true, loadError = null) }
        viewModelScope.launch {
            try {
                val listing = async { runCatching { api.fullListing(listingId).listing }.getOrNull() }
                val prices = api.promotionPrices().filter { it.type in PROMOTION_ORDER }.sortedBy { PROMOTION_ORDER.indexOf(it.type) }
                _state.update { s -> s.copy(loading = false, prices = prices, listing = listing.await(), selected = s.selected ?: prices.firstOrNull()?.type) }
            } catch (e: CancellationException) {
                throw e
            } catch (e: Exception) {
                _state.update { it.copy(loading = false, loadError = profileErrorOf(e)) }
            }
        }
    }

    fun select(type: String) = _state.update { it.copy(selected = type, error = null) }

    fun pay() {
        val s = _state.value
        val type = s.selected ?: return
        if (s.phase != PromotePhase.Choosing) return
        _state.update { it.copy(phase = PromotePhase.Paying, error = null) }
        viewModelScope.launch {
            try {
                val purchase = api.purchase(listingId, type)
                if (isTestCheckout(purchase.checkoutUrl)) {
                    api.confirmTestPayment(purchase.paymentId)
                    _state.update { it.copy(phase = PromotePhase.Done(type)) }
                } else {
                    val url = absoluteUrl(purchase.checkoutUrl)
                    _state.update { it.copy(phase = PromotePhase.AwaitingPayment(purchase.paymentId, url), openUrl = url) }
                }
            } catch (e: CancellationException) {
                throw e
            } catch (e: Exception) {
                _state.update { it.copy(phase = PromotePhase.Choosing, error = profileErrorOf(e)) }
            }
        }
    }

    fun checkoutOpened() = _state.update { it.copy(openUrl = null) }

    fun reopenCheckout() {
        val phase = _state.value.phase as? PromotePhase.AwaitingPayment ?: return
        _state.update { it.copy(openUrl = phase.checkoutUrl) }
    }

    /** "Yoxla": looks the payment up in /me/payments. */
    fun check() {
        val phase = _state.value.phase as? PromotePhase.AwaitingPayment ?: return
        if (_state.value.checking) return
        _state.update { it.copy(checking = true, error = null) }
        viewModelScope.launch {
            try {
                val payment = api.payments().firstOrNull { it.id == phase.paymentId }
                _state.update {
                    when (payment?.status) {
                        "succeeded" -> it.copy(checking = false, phase = PromotePhase.Done(it.selected.orEmpty()))
                        "failed" -> it.copy(checking = false, phase = PromotePhase.Choosing, error = ProfileError.PaymentFailed)
                        else -> it.copy(checking = false, phase = phase.copy(stillWaiting = true))
                    }
                }
            } catch (e: CancellationException) {
                throw e
            } catch (e: Exception) {
                _state.update { it.copy(checking = false, error = profileErrorOf(e)) }
            }
        }
    }

    /** Leaves the waiting state, e.g. to pick another option. */
    fun cancelWaiting() = _state.update { it.copy(phase = PromotePhase.Choosing, error = null) }

    companion object {
        val PROMOTION_ORDER = listOf("bump", "vip7", "vip30")
        private const val KEY_SELECTED = "promote_selected"
        private const val KEY_PAYMENT_ID = "promote_payment_id"
        private const val KEY_CHECKOUT_URL = "promote_checkout_url"
    }
}
