package az.kendli.core.model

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
