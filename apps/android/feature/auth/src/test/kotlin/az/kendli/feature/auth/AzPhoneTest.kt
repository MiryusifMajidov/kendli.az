package az.kendli.feature.auth

import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Test

class AzPhoneTest {

    @Test fun `sanitize keeps local digits from every common spelling`() {
        assertEquals("501234567", AzPhone.sanitize("501234567"))
        assertEquals("501234567", AzPhone.sanitize("050 123 45 67"))
        assertEquals("501234567", AzPhone.sanitize("+994 50 123 45 67"))
        assertEquals("501234567", AzPhone.sanitize("+994 050 123-45-67"))
        assertEquals("501234567", AzPhone.sanitize("(050) 123 45 67"))
        assertEquals("101234567", AzPhone.sanitize("010 123 45 67"))
    }

    @Test fun `sanitize does not strip 99 numbers while typing`() {
        assertEquals("994", AzPhone.sanitize("994"))
        assertEquals("994123456", AzPhone.sanitize("99 412 34 56"))
    }

    @Test fun `sanitize drops letters and caps length`() {
        assertEquals("55", AzPhone.sanitize("5a5"))
        assertEquals("501234567", AzPhone.sanitize("5012345678"))
        assertEquals("", AzPhone.sanitize("0"))
        assertEquals("", AzPhone.sanitize(""))
    }

    @Test fun `every mobile prefix is valid`() {
        for (p in listOf("10", "50", "51", "55", "60", "70", "77", "99")) {
            assertTrue(p, AzPhone.isValid("${p}1234567"))
        }
    }

    @Test fun `wrong prefix, short or long numbers are invalid`() {
        assertFalse(AzPhone.isValid("121234567"))
        assertFalse(AzPhone.isValid("40123456"))
        assertFalse(AzPhone.isValid("50123456"))
        assertFalse(AzPhone.isValid("5012345678"))
        assertFalse(AzPhone.isValid(""))
    }

    @Test fun `wrong prefix is reported only once two digits are typed`() {
        assertFalse(AzPhone.hasWrongPrefix(""))
        assertFalse(AzPhone.hasWrongPrefix("1"))
        assertFalse(AzPhone.hasWrongPrefix("50"))
        assertTrue(AzPhone.hasWrongPrefix("12"))
        assertTrue(AzPhone.hasWrongPrefix("401234567"))
    }

    @Test fun `toE164 adds the country code for valid numbers only`() {
        assertEquals("+994501234567", AzPhone.toE164("501234567"))
        assertNull(AzPhone.toE164("121234567"))
        assertNull(AzPhone.toE164("5012"))
    }

    @Test fun `format groups as typed`() {
        assertEquals("", AzPhone.format(""))
        assertEquals("5", AzPhone.format("5"))
        assertEquals("50", AzPhone.format("50"))
        assertEquals("50 1", AzPhone.format("501"))
        assertEquals("50 123", AzPhone.format("50123"))
        assertEquals("50 123 4", AzPhone.format("501234"))
        assertEquals("50 123 45 6", AzPhone.format("50123456"))
        assertEquals("50 123 45 67", AzPhone.format("501234567"))
    }

    @Test fun `cursor mapping round-trips for every length and offset`() {
        val full = "501234567"
        for (len in 0..full.length) {
            val raw = full.take(len)
            val formatted = AzPhone.format(raw)
            for (offset in 0..len) {
                val t = AzPhone.originalToFormatted(offset)
                assertTrue("t=$t len=$len", t in 0..formatted.length)
                assertEquals(offset, AzPhone.formattedToOriginal(t, len))
            }
            for (t in 0..formatted.length) {
                assertTrue(AzPhone.formattedToOriginal(t, len) in 0..len)
            }
        }
    }

    @Test fun `cursor after a space maps to the next digit`() {
        // "50 1": the space sits at index 2; a cursor right after it is after 2 raw digits.
        assertEquals(2, AzPhone.formattedToOriginal(3, 3))
        assertEquals(3, AzPhone.formattedToOriginal(4, 3))
        assertEquals(4, AzPhone.originalToFormatted(3))
    }
}
