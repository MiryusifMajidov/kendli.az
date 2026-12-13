package az.kendli.feature.detail

import java.util.Locale

/*
 * Pure formatting helpers for the listing page. No Android types here, so they run in JVM unit tests;
 * the composables turn the results into localized strings.
 */

/** The language the user reads: Russian when the device is set to Russian, Azerbaijani otherwise. */
fun appLanguage(locale: Locale = Locale.getDefault()): String = if (locale.language == "ru") "ru" else "az"

private val ISO = Regex("""^(\d{4})-(\d{2})-(\d{2})[T ](\d{2}):(\d{2}):(\d{2})(?:\.(\d{1,9}))?(Z|[+-]\d{2}:?\d{2})?$""")

/**
 * "2026-12-10T08:30:00.123Z" → epoch milliseconds. Written by hand because java.time needs API 26
 * and the app supports API 24. Returns null for anything it cannot read.
 */
fun parseIsoMillis(iso: String?): Long? {
    val m = ISO.matchEntire(iso?.trim() ?: return null) ?: return null
    val g = m.groupValues
    val year = g[1].toInt(); val month = g[2].toInt(); val day = g[3].toInt()
    val hour = g[4].toInt(); val minute = g[5].toInt(); val second = g[6].toInt()
    if (month !in 1..12 || day !in 1..31 || hour > 23 || minute > 59 || second > 60) return null
    val millis = g[7].takeIf { it.isNotEmpty() }?.padEnd(3, '0')?.take(3)?.toInt() ?: 0
    val offsetMinutes = when (val z = g[8]) {
        "", "Z" -> 0
        else -> {
            val digits = z.drop(1).replace(":", "")
            val total = digits.take(2).toInt() * 60 + digits.drop(2).toInt()
            if (z.startsWith("-")) -total else total
        }
    }
    val days = daysFromCivil(year, month, day)
    val seconds = days * 86_400L + hour * 3_600L + minute * 60L + second - offsetMinutes * 60L
    return seconds * 1_000L + millis
}

/** Days since 1970-01-01 for a proleptic Gregorian date (H. Hinnant's algorithm). */
private fun daysFromCivil(year: Int, month: Int, day: Int): Long {
    val y = if (month <= 2) year - 1 else year
    val era = (if (y >= 0) y else y - 399) / 400
    val yoe = y - era * 400
    val mp = (month + 9) % 12
    val doy = (153 * mp + 2) / 5 + day - 1
    val doe = yoe * 365 + yoe / 4 - yoe / 100 + doy
    return era * 146_097L + doe - 719_468L
}

/** The calendar year of an ISO timestamp, e.g. "member since 2024". */
fun yearOf(iso: String?): Int? = iso?.trim()?.take(4)?.toIntOrNull()?.takeIf { it in 2000..2200 }

/** How long ago something happened, in the one unit that reads naturally. */
sealed interface Age {
    data object JustNow : Age
    data class Hours(val n: Int) : Age
    data class Days(val n: Int) : Age
    data class Months(val n: Int) : Age
    data class Years(val n: Int) : Age
}

fun ageOf(thenMillis: Long, nowMillis: Long): Age {
    val minutes = ((nowMillis - thenMillis) / 60_000L).coerceAtLeast(0)
    val hours = minutes / 60
    val days = hours / 24
    return when {
        hours < 1 -> Age.JustNow
        hours < 24 -> Age.Hours(hours.toInt())
        days < 30 -> Age.Days(days.toInt())
        days < 365 -> Age.Months((days / 30).toInt().coerceAtLeast(1))
        else -> Age.Years((days / 365).toInt())
    }
}

/** "12.000" → "12", "1500.5" → "1 500,5", "0.125" → "0,125". Space thousands, decimal comma (as on the web). */
fun formatQuantity(raw: String?): String? {
    val value = raw?.trim()?.toBigDecimalOrNull() ?: return null
    if (value.signum() <= 0) return null
    val plain = value.stripTrailingZeros().toPlainString()
    val whole = plain.substringBefore('.')
    val fraction = plain.substringAfter('.', "")
    val grouped = whole.reversed().chunked(3).joinToString(" ").reversed()
    return if (fraction.isEmpty()) grouped else "$grouped,$fraction"
}

/** Thousands with a space: 12500 → "12 500". */
fun formatCount(n: Int): String = n.toString().reversed().chunked(3).joinToString(" ").reversed()

/**
 * The unit price is shown only in the seller's own unit and only when it adds something:
 * not for single items (quantity 1, or the unit "ədəd").
 */
fun showsUnitPrice(priceUnitQ: Long?, unit: String?, quantity: String?): Boolean {
    if (priceUnitQ == null || unit.isNullOrBlank() || unit == "eded") return false
    return quantity?.trim()?.toBigDecimalOrNull()?.compareTo(java.math.BigDecimal.ONE) != 0
}
