package az.kendli.feature.detail

import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Test
import java.util.Calendar
import java.util.GregorianCalendar
import java.util.Locale
import java.util.TimeZone

class ListingFormatTest {
    private fun utc(y: Int, m: Int, d: Int, h: Int = 0, min: Int = 0, s: Int = 0, ms: Int = 0): Long =
        GregorianCalendar(TimeZone.getTimeZone("UTC")).apply {
            clear(); set(y, m - 1, d, h, min, s); set(Calendar.MILLISECOND, ms)
        }.timeInMillis

    @Test fun `parses ISO timestamps from the API`() {
        assertEquals(0L, parseIsoMillis("1970-01-01T00:00:00Z"))
        assertEquals(utc(2026, 12, 10, 8, 30, 0, 123), parseIsoMillis("2026-12-10T08:30:00.123Z"))
        assertEquals(utc(2024, 2, 29, 23, 59, 59), parseIsoMillis("2024-02-29T23:59:59Z"))
        assertEquals(utc(2026, 12, 10, 4, 30), parseIsoMillis("2026-12-10T08:30:00+04:00"))
        assertEquals(utc(2026, 1, 1, 12, 0, 0, 456), parseIsoMillis("2026-01-01T12:00:00.456789Z"))
        assertEquals(utc(1999, 3, 1), parseIsoMillis("1999-03-01 00:00:00"))
    }

    @Test fun `rejects what it cannot read`() {
        assertNull(parseIsoMillis(null))
        assertNull(parseIsoMillis(""))
        assertNull(parseIsoMillis("yesterday"))
        assertNull(parseIsoMillis("2026-13-01T00:00:00Z"))
    }

    @Test fun `age picks one natural unit`() {
        val now = utc(2026, 12, 14, 12)
        assertEquals(Age.JustNow, ageOf(now - 59 * 60_000L, now))
        assertEquals(Age.JustNow, ageOf(now + 60_000L, now))
        assertEquals(Age.Hours(5), ageOf(now - 5 * 3_600_000L, now))
        assertEquals(Age.Days(3), ageOf(now - 3 * 86_400_000L, now))
        assertEquals(Age.Months(2), ageOf(now - 65 * 86_400_000L, now))
        assertEquals(Age.Years(1), ageOf(now - 400 * 86_400_000L, now))
    }

    @Test fun `quantity drops trailing zeros and groups thousands`() {
        assertEquals("12", formatQuantity("12.000"))
        assertEquals("0,125", formatQuantity("0.125"))
        assertEquals("1 500,5", formatQuantity("1500.500"))
        assertEquals("2 000 000", formatQuantity("2000000"))
        assertNull(formatQuantity(null))
        assertNull(formatQuantity("abc"))
        assertNull(formatQuantity("0"))
    }

    @Test fun `count groups thousands`() {
        assertEquals("0", formatCount(0))
        assertEquals("999", formatCount(999))
        assertEquals("12 500", formatCount(12500))
    }

    @Test fun `unit price only in the seller's unit and not for single items`() {
        assertTrue(showsUnitPrice(42_500, "sot", "12.000"))
        assertTrue(showsUnitPrice(55, "kq", null))
        assertFalse(showsUnitPrice(55, "kq", "1.000"))
        assertFalse(showsUnitPrice(1_000_000, "eded", "3"))
        assertFalse(showsUnitPrice(null, "sot", "12"))
        assertFalse(showsUnitPrice(100, null, "12"))
    }

    @Test fun `member-since year`() {
        assertEquals(2024, yearOf("2024-05-01T10:00:00.000Z"))
        assertNull(yearOf(null))
        assertNull(yearOf("abc"))
    }

    @Test fun `app language is Russian only for a Russian device`() {
        assertEquals("ru", appLanguage(Locale("ru", "RU")))
        assertEquals("az", appLanguage(Locale("az", "AZ")))
        assertEquals("az", appLanguage(Locale.ENGLISH))
    }
}
