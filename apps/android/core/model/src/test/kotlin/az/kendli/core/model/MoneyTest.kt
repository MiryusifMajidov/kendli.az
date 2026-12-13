package az.kendli.core.model

import org.junit.Assert.assertEquals
import org.junit.Assert.assertNull
import org.junit.Test

class MoneyTest {
    @Test fun unitPriceFromTotal() = assertEquals(PriceResult(8_500_000, 42_500), derivePrice(PriceMode.Total, 8_500_000, 200.0))
    @Test fun totalFromUnitPrice() = assertEquals(PriceResult(60_000, 20), derivePrice(PriceMode.Unit, 20, 3000.0))
    @Test fun rejectsZero() = assertNull(derivePrice(PriceMode.Total, 0, 10.0))
    @Test fun formats() {
        assertEquals("85 000 ₼", formatAzn(8_500_000))
        assertEquals("0,55 ₼", formatAzn(55))
        assertEquals("425,50 ₼", formatAzn(42_550))
    }
}
