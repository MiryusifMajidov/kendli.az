package az.sifte.core.model

import org.junit.Assert.assertEquals
import org.junit.Assert.assertNull
import org.junit.Test

class ManatTextTest {
    private fun check(expected: Long?, vararg texts: String) = texts.forEach { assertEquals(it, expected, parseManatText(it)) }

    @Test fun groupsOfThreeAreThousands() {
        check(4_500_000, "45.000", "45,000", "45 000", "45\u00A0000", "45000")
        check(123_450_000, "1.234.500", "1 234 500", "1,234,500")
    }

    @Test fun oneOrTwoDigitsAreQepik() {
        check(4_550, "45,50", "45.50", "45,5", " 45.5 ")
        check(50, "0,5", ",5", "0.50")
        check(4_500_050, "45 000,50", "45.000,50", "45,000.50")
        check(0, "0", "0,00")
    }

    @Test fun anythingElseIsInvalid() {
        listOf(
            "", " ", ".", "10,", "0,004", "0.500", "12,3456", "1.2.3", "1.234.50", "1.234,567", "1234.567", "1.234 500",
            "45 00", "1000 000", "45  000", "-5", "12a", "1234567890123",
        ).forEach { assertNull(it, parseManatText(it)) }
    }
}
