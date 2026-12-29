package az.sifte.core.model

import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertTrue
import org.junit.Test

class SharedRulesTest {
    @Test fun verifiedNeedsLevelTwo() {
        assertFalse(isVerified(0))
        assertFalse(isVerified(1))
        assertTrue(isVerified(2))
    }

    @Test fun plainLettersMatchAzerbaijaniNames() {
        assertEquals("seki", foldAz("Şəki"))
        assertEquals("gence", foldAz("GƏNCƏ"))
        assertEquals("imisli", foldAz("İmişli"))
        assertEquals("agcabedi", foldAz("Ağcabədi"))
    }
}
