package az.kendli.core.model

import org.junit.Assert.assertEquals
import org.junit.Assert.assertNull
import org.junit.Test

class PriceLabelTest {
    private fun card(total: Long?, unitQ: Long?, unit: String?, qty: String?) =
        ListingCard(id = "1", category = Category.Land, dealType = "sale", title = "t", priceTotalQ = total, priceUnitQ = unitQ, unit = unit, quantity = qty)

    @Test fun landShowsTotalAndPerSot() {
        val c = card(8_500_000, 42_500, "sot", "200")
        assertEquals("85 000 ₼", c.priceMainLabel)
        assertEquals("425 ₼ / sot", c.unitPriceLabel)
    }

    @Test fun rentPerDayShowsUnitInMainPrice() {
        val c = card(8_000, 8_000, "gun", "1")
        assertEquals("80 ₼ / gün", c.priceMainLabel)
        assertNull(c.unitPriceLabel)
    }

    @Test fun negotiableHasNoPrice() {
        assertNull(card(null, null, "sot", null).priceMainLabel)
    }

    @Test fun singleItemShowsPlainTotal() {
        assertEquals("1 800 ₼", card(180_000, 180_000, "eded", "1").priceMainLabel)
    }
}
