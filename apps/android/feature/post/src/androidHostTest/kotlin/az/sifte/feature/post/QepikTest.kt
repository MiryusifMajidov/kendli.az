package az.sifte.feature.post

import org.junit.Assert.assertEquals
import org.junit.Assert.assertNull
import org.junit.Test

class QepikTest {
    @Test fun wholeManat() = assertEquals(42_500L, Qepik.fromManatText("425"))
    @Test fun commaDecimal() = assertEquals(42_550L, Qepik.fromManatText("425,5"))
    @Test fun dotDecimal() = assertEquals(55L, Qepik.fromManatText("0.55"))
    @Test fun spacesAsThousands() = assertEquals(8_500_000L, Qepik.fromManatText("85 000"))
    @Test fun dotAsThousands() = assertEquals(4_500_000L, Qepik.fromManatText("45.000"))
    @Test fun threeDigitsAreThousandsNotQepik() = assertEquals(1_234_500L, Qepik.fromManatText("12,345"))
    @Test fun trailingCommaIsInvalid() = assertNull(Qepik.fromManatText("10,"))
    @Test fun maxPriceIsExact() = assertEquals(PostLimits.MAX_PRICE_Q, Qepik.fromManatText("100000000"))
    @Test fun zeroIsInvalid() = assertNull(Qepik.fromManatText("0"))
    @Test fun lessThanOneQepikIsInvalid() = assertNull(Qepik.fromManatText("0,004"))
    @Test fun emptyIsInvalid() = assertNull(Qepik.fromManatText(" "))
    @Test fun lettersAreInvalid() = assertNull(Qepik.fromManatText("12a"))
    @Test fun negativeIsInvalid() = assertNull(Qepik.fromManatText("-5"))
    @Test fun twoDecimalMarksAreInvalid() = assertNull(Qepik.fromManatText("1,2,3"))

    @Test fun sanitizeKeepsDigitsAndMarks() = assertEquals("1 200,5", sanitizeDecimalInput("1 200,5₼x"))
    @Test fun sanitizeWhole() = assertEquals("2015", sanitizeWholeInput("20a15"))
    @Test fun sanitizeWholeLimitsLength() = assertEquals("2015", sanitizeWholeInput("201599", 4))
}
