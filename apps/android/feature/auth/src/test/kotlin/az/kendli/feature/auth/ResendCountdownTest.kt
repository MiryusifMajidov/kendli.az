package az.kendli.feature.auth

import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertTrue
import org.junit.Test

class ResendCountdownTest {

    @Test fun `start uses the API seconds`() {
        assertEquals(60, ResendCountdown.start(60))
        assertEquals(42, ResendCountdown.start(42))
        assertEquals(0, ResendCountdown.start(0))
    }

    @Test fun `start falls back to the default when the API sends nothing or a negative ttl`() {
        assertEquals(ResendCountdown.DEFAULT_SECONDS, ResendCountdown.start(null))
        // Redis TTL returns -1 / -2 for keys without expiry or already gone.
        assertEquals(ResendCountdown.DEFAULT_SECONDS, ResendCountdown.start(-1))
        assertEquals(ResendCountdown.DEFAULT_SECONDS, ResendCountdown.start(-2))
    }

    @Test fun `tick counts down and stops at zero`() {
        var s = ResendCountdown.start(3)
        s = ResendCountdown.tick(s); assertEquals(2, s)
        s = ResendCountdown.tick(s); assertEquals(1, s)
        s = ResendCountdown.tick(s); assertEquals(0, s)
        s = ResendCountdown.tick(s); assertEquals(0, s)
    }

    @Test fun `resend allowed only at zero`() {
        assertFalse(ResendCountdown.canResend(1))
        assertFalse(ResendCountdown.canResend(60))
        assertTrue(ResendCountdown.canResend(0))
        assertTrue(ResendCountdown.canResend(-5))
    }

    @Test fun `format shows minutes and padded seconds`() {
        assertEquals("1:00", ResendCountdown.format(60))
        assertEquals("1:05", ResendCountdown.format(65))
        assertEquals("0:09", ResendCountdown.format(9))
        assertEquals("0:00", ResendCountdown.format(0))
        assertEquals("0:00", ResendCountdown.format(-3))
    }
}
