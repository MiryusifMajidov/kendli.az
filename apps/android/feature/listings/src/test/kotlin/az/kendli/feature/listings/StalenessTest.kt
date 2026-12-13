package az.kendli.feature.listings

import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertTrue
import org.junit.Test

class StalenessTest {
    private val loadedAt = 1_765_700_000_000L

    @Test fun `the rule is two minutes`() {
        assertEquals(120_000L, STALE_AFTER_MS)
    }

    @Test fun `nothing loaded yet is never stale`() {
        assertFalse(isStale(0L, loadedAt))
    }

    @Test fun `data up to two minutes old is kept`() {
        assertFalse(isStale(loadedAt, loadedAt))
        assertFalse(isStale(loadedAt, loadedAt + 60_000L))
        assertFalse(isStale(loadedAt, loadedAt + 120_000L))
    }

    @Test fun `data older than two minutes is refreshed`() {
        assertTrue(isStale(loadedAt, loadedAt + 120_001L))
        assertTrue(isStale(loadedAt, loadedAt + 60 * 60_000L))
    }

    @Test fun `a clock that went backwards counts as stale`() {
        assertTrue(isStale(loadedAt, loadedAt - 1_000L))
    }

    @Test fun `a custom age can be given`() {
        assertFalse(isStale(loadedAt, loadedAt + 5_000L, maxAgeMs = 10_000L))
        assertTrue(isStale(loadedAt, loadedAt + 10_001L, maxAgeMs = 10_000L))
    }
}
