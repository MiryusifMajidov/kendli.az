package az.sifte.feature.listings

import az.sifte.core.model.ListingCard
import az.sifte.core.model.SearchPage
import az.sifte.core.network.ApiException

/** What went wrong, in terms a screen can explain in plain words. */
enum class ListingsError { Network, RateLimited, NotFound, SavedSearchLimit, Invalid, SignIn, Server, DemoListing, NoPhone }

/** Maps an API or network failure to a [ListingsError]. */
fun listingsErrorOf(error: Throwable): ListingsError = when (error) {
    is ApiException -> when (error.code) {
        "contact_rate_limited" -> ListingsError.RateLimited
        "demo_listing" -> ListingsError.DemoListing
        "no_phone" -> ListingsError.NoPhone
        "listing_not_found", "saved_search_not_found" -> ListingsError.NotFound
        "saved_search_limit" -> ListingsError.SavedSearchLimit
        "validation_failed", "bbox_invalid" -> ListingsError.Invalid
        else -> when (error.status) {
            401, 403 -> ListingsError.SignIn
            404 -> ListingsError.NotFound
            409 -> ListingsError.SavedSearchLimit
            429 -> ListingsError.RateLimited
            in 400..499 -> ListingsError.Invalid
            else -> ListingsError.Server
        }
    }
    else -> ListingsError.Network
}

/** The search API serves at most 50 pages. */
const val MAX_PAGE = 50
const val PAGE_SIZE = 20

/** A quiet refresh fetches the pages already shown again, but not when the user is deeper than this. */
internal const val QUIET_MAX_PAGES = 5

/** Listings loaded so far for the current filters. */
data class PagedList(
    val items: List<ListingCard> = emptyList(),
    val page: Int = 0,
    val total: Int = 0,
    val endReached: Boolean = false,
) {
    val nextPage: Int get() = page + 1

    /** Page 1 replaces the list; later pages append, skipping cards already shown (bumps move listings between pages). */
    fun append(result: SearchPage<ListingCard>): PagedList {
        val merged = if (result.page <= 1) result.items.distinctBy { it.id }
        else {
            val seen = items.mapTo(HashSet()) { it.id }
            items + result.items.filter { seen.add(it.id) }
        }
        return PagedList(
            items = merged,
            page = result.page,
            total = result.total,
            endReached = !result.hasMore || result.items.isEmpty() || result.page >= MAX_PAGE,
        )
    }
}

enum class LoadStatus { Loading, Refreshing, Ready, Error }

/** One-shot messages shown in a snackbar. */
sealed interface BrowseNotice {
    data object SearchSaved : BrowseNotice
    data class Failed(val error: ListingsError) : BrowseNotice
}

data class BrowseUiState(
    val tab: BrowseTab,
    val filters: BrowseFilters,
    /** The text in the search field; applied to [filters] after a short pause in typing. */
    val queryText: String = "",
    val list: PagedList = PagedList(),
    val status: LoadStatus = LoadStatus.Loading,
    /** Why the first page failed, when [status] is [LoadStatus.Error]. */
    val error: ListingsError? = null,
    val loadingMore: Boolean = false,
    val loadMoreFailed: Boolean = false,
    val districts: List<District> = emptyList(),
    val types: List<ListingType> = emptyList(),
    val signedIn: Boolean = false,
    val saving: Boolean = false,
    val notice: BrowseNotice? = null,
    /** Listing whose phone number is being fetched for "Zəng et". */
    val contactLoadingId: String? = null,
    /** Number to open in the dialer; cleared once the screen has opened it. */
    val dialPhone: String? = null,
    /** When the grid was last loaded from page 1 (epoch millis; 0 = never), for the 2-minute rule. */
    val loadedAt: Long = 0L,
) {
    val isEmpty: Boolean get() = status == LoadStatus.Ready && list.items.isEmpty()
    fun districtName(id: Int?): String? = id?.let { d -> districts.firstOrNull { it.id == d }?.name }
}
