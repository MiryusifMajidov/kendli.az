package az.kendli.feature.inbox.logic

import java.util.TimeZone
import org.junit.Assert.assertEquals
import org.junit.Assert.assertNull
import org.junit.Test

class TimeFormatTest {
    private val baku = TimeZone.getTimeZone("GMT+04:00")
    private val utc = TimeZone.getTimeZone("UTC")

    @Test fun `parses API timestamps with millis and Z`() {
        assertEquals(0L, parseIsoMillis("1970-01-01T00:00:00.000Z"))
        assertEquals(1_765_707_630_123L, parseIsoMillis("2025-12-14T10:20:30.123Z"))
    }

    @Test fun `parses offsets, microseconds and missing seconds`() {
        assertEquals(parseIsoMillis("2025-12-14T10:20:30.123Z"), parseIsoMillis("2025-12-14T14:20:30.123+04:00"))
        assertEquals(parseIsoMillis("2025-12-14T10:20:30.123Z"), parseIsoMillis("2025-12-14T10:20:30.123456Z"))
        assertEquals(parseIsoMillis("2025-12-14T10:20:00Z"), parseIsoMillis("2025-12-14T10:20Z"))
        assertEquals(parseIsoMillis("2024-02-29T00:00:00Z")!! + 86_400_000L, parseIsoMillis("2024-03-01T00:00:00Z"))
    }

    @Test fun `rejects garbage`() {
        assertNull(parseIsoMillis(null))
        assertNull(parseIsoMillis(""))
        assertNull(parseIsoMillis("yesterday"))
        assertNull(parseIsoMillis("2025-13-01T00:00:00Z"))
    }

    @Test fun `clock uses the local zone`() {
        val t = parseIsoMillis("2025-12-14T10:05:00Z")!!
        assertEquals("14:05", clockText(t, baku))
        assertEquals("10:05", clockText(t, utc))
    }

    @Test fun `list time is clock today, yesterday, then a date`() {
        val now = parseIsoMillis("2025-12-14T08:00:00Z")!! // 12:00 in Baku
        assertEquals(ListTime.Clock("10:30"), listTime(parseIsoMillis("2025-12-14T06:30:00Z")!!, now, baku))
        assertEquals(ListTime.Yesterday, listTime(parseIsoMillis("2025-12-13T19:00:00Z")!!, now, baku))
        // 20:30 UTC on the 13th is already 00:30 on the 14th in Baku.
        assertEquals(ListTime.Clock("00:30"), listTime(parseIsoMillis("2025-12-13T20:30:00Z")!!, now, baku))
        assertEquals(ListTime.Date(LocalDay(2025, 11, 2), showYear = false), listTime(parseIsoMillis("2025-11-02T10:00:00Z")!!, now, baku))
        assertEquals(ListTime.Date(LocalDay(2024, 12, 31), showYear = true), listTime(parseIsoMillis("2024-12-31T10:00:00Z")!!, now, baku))
    }

    @Test fun `day label across new year`() {
        val now = parseIsoMillis("2026-01-01T09:00:00Z")!!
        assertEquals(DayLabel.Yesterday, dayLabel(parseIsoMillis("2025-12-31T09:00:00Z")!!, now, utc))
        assertEquals(DayLabel.Today, dayLabel(now, now, utc))
    }

    @Test fun `durations`() {
        assertEquals("0:00", durationText(0))
        assertEquals("0:07", durationText(7))
        assertEquals("1:00", durationText(60))
        assertEquals("0:00", durationText(-3))
    }
}
