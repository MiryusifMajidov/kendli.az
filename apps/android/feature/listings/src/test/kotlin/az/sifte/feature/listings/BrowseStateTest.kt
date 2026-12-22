package az.sifte.feature.listings

import az.sifte.core.model.Category
import az.sifte.core.model.ListingCard
import az.sifte.core.model.SearchPage
import az.sifte.core.network.ApiException
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Test
import java.io.IOException

class BrowseStateTest {

    private fun card(id: String, unitQ: Long? = null, totalQ: Long? = null, unit: String? = null, quantity: String? = null) =
        ListingCard(id = id, category = Category.Service, dealType = "sale", title = id, priceTotalQ = totalQ, priceUnitQ = unitQ, unit = unit, quantity = quantity)

    @Test
    fun `first page replaces, next pages append without duplicates`() {
        val first = PagedList().append(SearchPage(listOf(card("a"), card("b")), total = 5, page = 1, limit = 2))
        assertEquals(listOf("a", "b"), first.items.map { it.id })
        assertFalse(first.endReached)
        assertEquals(2, first.nextPage)

        val second = first.append(SearchPage(listOf(card("b"), card("c")), total = 5, page = 2, limit = 2))
        assertEquals(listOf("a", "b", "c"), second.items.map { it.id })
        assertFalse(second.endReached)

        val last = second.append(SearchPage(listOf(card("d")), total = 5, page = 3, limit = 2))
        assertTrue(last.endReached)

        val refreshed = last.append(SearchPage(listOf(card("z")), total = 1, page = 1, limit = 2))
        assertEquals(listOf("z"), refreshed.items.map { it.id })
        assertTrue(refreshed.endReached)
    }

    @Test
    fun `paging stops at the API page limit and on empty pages`() {
        val capped = PagedList().append(SearchPage(listOf(card("a")), total = 10_000, page = MAX_PAGE, limit = 20))
        assertTrue(capped.endReached)
        val empty = PagedList().append(SearchPage(emptyList(), total = 100, page = 2, limit = 20))
        assertTrue(empty.endReached)
    }

    @Test
    fun `API error codes become friendly errors`() {
        assertEquals(ListingsError.RateLimited, listingsErrorOf(ApiException(429, "contact_rate_limited")))
        assertEquals(ListingsError.NotFound, listingsErrorOf(ApiException(404, "listing_not_found")))
        assertEquals(ListingsError.NotFound, listingsErrorOf(ApiException(404, "saved_search_not_found")))
        assertEquals(ListingsError.SavedSearchLimit, listingsErrorOf(ApiException(409, "saved_search_limit")))
        assertEquals(ListingsError.Invalid, listingsErrorOf(ApiException(400, "validation_failed")))
        assertEquals(ListingsError.Invalid, listingsErrorOf(ApiException(400, "bbox_invalid")))
        assertEquals(ListingsError.SignIn, listingsErrorOf(ApiException(401, "unknown")))
        assertEquals(ListingsError.Server, listingsErrorOf(ApiException(500, "unknown")))
        assertEquals(ListingsError.Network, listingsErrorOf(IOException("offline")))
    }

    @Test
    fun `service price shows the basis per unit even for one unit`() {
        assertEquals("40 ₼ / sot", servicePriceLabel(card("a", unitQ = 4000, totalQ = 4000, unit = "sot", quantity = "1")))
        assertEquals("150 ₼", servicePriceLabel(card("b", totalQ = 15000)))
        assertNull(servicePriceLabel(card("c")))
    }

    @Test
    fun `map pin shows total, else unit price`() {
        assertEquals("85 000 ₼", pinPrice(MapPoint("a", "t", priceTotalQ = 8_500_000, lat = 40.0, lng = 47.0)))
        assertEquals("2,50 ₼ / kq", pinPrice(MapPoint("b", "t", priceUnitQ = 250, unit = "kq", lat = 40.0, lng = 47.0)))
        assertNull(pinPrice(MapPoint("c", "t", lat = 40.0, lng = 47.0)))
    }

    @Test
    fun `launcher hands filters only to their tab, once`() {
        val launcher = BrowseLauncher()
        launcher.open(BrowseFilters(Category.Machinery, q = "traktor"))
        assertNull(launcher.take(BrowseTab.Market))
        assertEquals("traktor", launcher.take(BrowseTab.LandMachinery)?.q)
        assertNull(launcher.take(BrowseTab.LandMachinery))
        assertNull(launcher.pending.value)
    }

    @Test
    fun `ui state helpers`() {
        val state = BrowseUiState(
            tab = BrowseTab.Services,
            filters = BrowseFilters(Category.Service),
            status = LoadStatus.Ready,
            districts = listOf(District(3, "Quba")),
        )
        assertTrue(state.isEmpty)
        assertEquals("Quba", state.districtName(3))
        assertNull(state.districtName(4))
        assertFalse(state.copy(status = LoadStatus.Loading).isEmpty)
    }

    @Test fun `a seller without a number is not a missing listing`() {
        assertEquals(ListingsError.NoPhone, listingsErrorOf(ApiException(404, "no_phone")))
    }
}
