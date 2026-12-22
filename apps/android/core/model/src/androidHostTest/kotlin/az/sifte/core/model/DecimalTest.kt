package az.sifte.core.model

import java.math.BigDecimal
import java.math.RoundingMode
import kotlin.random.Random
import org.junit.Assert.assertEquals
import org.junit.Assert.assertNull
import org.junit.Test

class DecimalTest {
    @Test fun `agrees with BigDecimal on random numbers`() {
        val random = Random(7)
        val all = List(4_000) { BigDecimal.valueOf(random.nextLong(-9_999_999_999L, 9_999_999_999L), random.nextInt(0, 8)) }
        all.forEach { big ->
            val d = Decimal.parse(big.toPlainString())!!
            assertEquals(big.stripTrailingZeros().toPlainString(), d.stripped().toString())
            (0..3).forEach { n ->
                val expected = if (big.scale() <= n) big else big.setScale(n, RoundingMode.HALF_UP)
                assertEquals(expected.stripTrailingZeros().toPlainString(), d.rounded(n).stripped().toString())
            }
            assertEquals(big.movePointRight(2).setScale(0, RoundingMode.HALF_UP).toLong(), d.hundredths())
        }
        all.zipWithNext { a, b ->
            assertEquals(a.compareTo(b), Decimal.parse(a.toPlainString())!!.compareTo(Decimal.parse(b.toPlainString())!!))
        }
    }

    @Test fun `reads doubles with and without an exponent`() {
        assertEquals("10000000", Decimal.of(1.0E7)!!.stripped().toString())
        assertEquals("0.00012", Decimal.of(1.2E-4)!!.stripped().toString())
        assertEquals("12.5", Decimal.of(12.5)!!.stripped().toString())
        assertNull(Decimal.of(Double.NaN))
    }

    @Test fun `refuses what is not a number`() {
        listOf("", ".", "-", "1,5", "1.2.3", "abc", "1e", "9".repeat(19)).forEach { assertNull(it, Decimal.parse(it)) }
        assertEquals(Decimal.ONE, Decimal.parse("1.000"))
    }
}
