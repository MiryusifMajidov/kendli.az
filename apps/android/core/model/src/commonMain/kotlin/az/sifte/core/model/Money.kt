package az.sifte.core.model

import kotlin.math.abs
import kotlin.math.roundToLong

/** Money is integer qəpik (1 ₼ = 100 qəpik). Mirrors packages/shared/src/pricing.ts. */
enum class PriceMode { Total, Unit }

data class PriceResult(val totalQ: Long, val unitQ: Long)

fun derivePrice(mode: PriceMode, amountQ: Long, quantity: Double): PriceResult? {
    if (amountQ <= 0 || quantity <= 0.0 || quantity.isNaN()) return null
    return when (mode) {
        PriceMode.Total -> (amountQ / quantity).roundToLong().takeIf { it >= 1 }?.let { PriceResult(totalQ = amountQ, unitQ = it) }
        PriceMode.Unit -> PriceResult(totalQ = (amountQ * quantity).roundToLong(), unitQ = amountQ)
    }
}

/** "85 000 ₼", "0,55 ₼" — space grouping and a decimal comma, as the web shows it. */
fun formatAzn(q: Long): String {
    val manat = abs(q) / 100
    val qepik = abs(q) % 100
    val grouped = manat.toString().reversed().chunked(3).joinToString(" ").reversed()
    val sign = if (q < 0) "−" else ""
    val fraction = if (qepik != 0L) "," + qepik.toString().padStart(2, '0') else ""
    return "$sign$grouped$fraction ₼"
}

/** Whole manats, plain or in groups of three with the same separator, then maybe a separator and 1–2 digits of qəpik. */
private val MANAT = Regex("""(?:([1-9]\d{0,2}([ .,])\d{3}(?:\2\d{3})*)|(\d*))(?:([.,])(\d{1,2}))?""")
private const val MAX_MANAT_DIGITS = 12

/**
 * Money as people type it → qəpik: "45.000", "45 000" and "1.234.500" are whole manats, "45,50" and "0.5" have qəpik.
 * Null for everything else ("12,3456", "1.2.3", "10,"): a guess here would publish a wrong price. Zero is allowed.
 */
fun parseManatText(text: String): Long? {
    val clean = text.replace('\u00A0', ' ').replace('\u202F', ' ').trim()
    val (grouped, separator, plain, mark, fraction) = MANAT.matchEntire(clean)?.destructured ?: return null
    val whole = grouped.ifEmpty { plain }.filter { it.isDigit() }
    if (whole.isEmpty() && fraction.isEmpty()) return null
    // "1.234.50": the same mark cannot group thousands and start the qəpik.
    if (mark.isNotEmpty() && mark == separator) return null
    if (whole.length > MAX_MANAT_DIGITS) return null
    return whole.ifEmpty { "0" }.toLong() * 100 + fraction.padEnd(2, '0').toLong()
}
