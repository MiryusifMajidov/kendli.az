package az.kendli.feature.auth

import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertTrue
import org.junit.Test

class OtpCodeTest {

    @Test fun `typing keeps digits only, up to four`() {
        assertEquals("", OtpCode.clean(""))
        assertEquals("1", OtpCode.clean("1"))
        assertEquals("12", OtpCode.clean("1a2"))
        assertEquals("1234", OtpCode.clean("1234"))
        assertEquals("1234", OtpCode.clean("12345"))
    }

    @Test fun `pasted message picks the standalone four-digit group`() {
        assertEquals("4821", OtpCode.clean("kəndli.az kodunuz: 4821. 5 dəqiqə etibarlıdır"))
        assertEquals("0071", OtpCode.clean("Kod 0071"))
        assertEquals("1234", OtpCode.clean(" 1234 "))
        assertEquals("1234", OtpCode.clean("12 34 xx"))
    }

    @Test fun `complete means exactly four digits`() {
        assertTrue(OtpCode.isComplete("0000"))
        assertFalse(OtpCode.isComplete("123"))
        assertFalse(OtpCode.isComplete("12a4"))
    }
}
