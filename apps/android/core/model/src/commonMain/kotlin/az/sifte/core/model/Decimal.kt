package az.sifte.core.model

import kotlin.math.abs

/**
 * A small exact decimal for prices and quantities people type: [unscaled] / 10^[scale]. java.math is not
 * available on iOS. Numbers beyond 18 digits are not parsed: no real listing needs them.
 */
class Decimal private constructor(private val unscaled: Long, val scale: Int) : Comparable<Decimal> {
    fun signum(): Int = unscaled.compareTo(0L)

    /** Drops zeros at the end of the fraction: 12.500 → 12.5, 100 stays 100. */
    fun stripped(): Decimal {
        var u = unscaled
        var s = scale
        while (s > 0 && u % 10L == 0L) { u /= 10L; s-- }
        return Decimal(u, s)
    }

    /** At most [decimals] digits after the point, halves rounded away from zero. */
    fun rounded(decimals: Int): Decimal {
        if (scale <= decimals) return this
        val divisor = pow10(scale - decimals)
        val quotient = unscaled / divisor
        val rest = abs(unscaled % divisor)
        val up = if (rest >= divisor - rest) (if (unscaled < 0) -1L else 1L) else 0L
        return Decimal(quotient + up, decimals)
    }

    /** This number × 100 as a whole number (manat → qəpik, halves up), or null when it does not fit. */
    fun hundredths(): Long? {
        val r = rounded(2)
        val factor = pow10(2 - r.scale)
        if (abs(r.unscaled) > Long.MAX_VALUE / factor) return null
        return r.unscaled * factor
    }

    fun toDouble(): Double = toString().toDouble()

    override fun compareTo(other: Decimal): Int {
        val a = stripped()
        val b = other.stripped()
        if (a.signum() != b.signum()) return a.signum().compareTo(b.signum())
        val wholeA = a.unscaled / pow10(a.scale)
        val wholeB = b.unscaled / pow10(b.scale)
        if (wholeA != wholeB) return wholeA.compareTo(wholeB)
        // The fractions, padded to the same length; the signs are equal here.
        val digits = maxOf(a.scale, b.scale)
        val restA = (a.unscaled % pow10(a.scale)) * pow10(digits - a.scale)
        val restB = (b.unscaled % pow10(b.scale)) * pow10(digits - b.scale)
        return restA.compareTo(restB)
    }

    override fun equals(other: Any?): Boolean = other is Decimal && compareTo(other) == 0
    override fun hashCode(): Int = stripped().let { 31 * it.unscaled.hashCode() + it.scale }

    /** Plain notation, never with an exponent: "1500.5". */
    override fun toString(): String {
        if (scale == 0) return unscaled.toString()
        val digits = abs(unscaled).toString().padStart(scale + 1, '0')
        return (if (unscaled < 0) "-" else "") + digits.dropLast(scale) + "." + digits.takeLast(scale)
    }

    companion object {
        val ZERO = Decimal(0L, 0)
        val ONE = Decimal(1L, 0)
        private const val MAX_DIGITS = 18
        private val FORMAT = Regex("""^([+-]?)(\d*)(?:\.(\d*))?(?:[eE]([+-]?\d{1,3}))?$""")

        private fun pow10(n: Int): Long {
            var p = 1L
            repeat(n) { p *= 10L }
            return p
        }

        /** "12", "0.50", ".5", "1.0E7" → a number; null for anything else. */
        fun parse(text: String): Decimal? {
            val (sign, whole, fraction, exponent) = FORMAT.matchEntire(text)?.destructured ?: return null
            if (whole.isEmpty() && fraction.isEmpty()) return null
            var digits = (whole + fraction).trimStart('0').ifEmpty { "0" }
            if (digits == "0") return ZERO
            var scale = fraction.length - (exponent.toIntOrNull() ?: 0)
            while (digits.length > MAX_DIGITS && scale > 0 && digits.endsWith('0')) { digits = digits.dropLast(1); scale-- }
            if (scale < 0) {
                if (digits.length - scale > MAX_DIGITS) return null
                digits += "0".repeat(-scale)
                scale = 0
            }
            if (digits.length > MAX_DIGITS || scale > MAX_DIGITS) return null
            val value = digits.toLong()
            return Decimal(if (sign == "-") -value else value, scale)
        }

        /** The shortest decimal that reads back as [value]; tiny and huge values that do not fit become null. */
        fun of(value: Double): Decimal? = if (value.isNaN() || value.isInfinite()) null else parse(value.toString())
    }
}
