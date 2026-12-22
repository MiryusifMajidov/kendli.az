package az.sifte.feature.inbox.logic


/*
 * Date helpers without java.time (minSdk 24 has no java.time and the app does not desugar).
 * All functions are pure so they can be unit-tested with a fixed clock and time zone.
 */

private val ISO = Regex("""^(\d{4})-(\d{2})-(\d{2})[T ](\d{2}):(\d{2})(?::(\d{2})(?:[.,](\d{1,9}))?)?(Z|[+-]\d{2}(?::?\d{2})?)?$""")

/** Parses ISO-8601 timestamps as the API sends them ("2026-12-14T10:20:30.123Z") into epoch millis. */
fun parseIsoMillis(text: String?): Long? {
    val m = ISO.matchEntire(text?.trim() ?: return null) ?: return null
    val g = m.groupValues
    val year = g[1].toInt(); val month = g[2].toInt(); val day = g[3].toInt()
    val hour = g[4].toInt(); val minute = g[5].toInt(); val second = g[6].ifEmpty { "0" }.toInt()
    if (month !in 1..12 || day !in 1..31 || hour > 23 || minute > 59 || second > 60) return null
    val millis = g[7].takeIf { it.isNotEmpty() }?.padEnd(3, '0')?.take(3)?.toInt() ?: 0
    val offsetMinutes = when (val zone = g[8]) {
        "", "Z" -> 0
        else -> {
            val sign = if (zone[0] == '-') -1 else 1
            val digits = zone.substring(1).replace(":", "")
            val h = digits.take(2).toInt()
            val mm = if (digits.length >= 4) digits.substring(2, 4).toInt() else 0
            sign * (h * 60 + mm)
        }
    }
    val days = daysFromCivil(year, month, day)
    val seconds = days * 86_400L + hour * 3_600L + minute * 60L + second - offsetMinutes * 60L
    return seconds * 1_000L + millis
}

/** Days since 1970-01-01 for a proleptic Gregorian date (Howard Hinnant's algorithm). */
private fun daysFromCivil(year: Int, month: Int, day: Int): Long {
    val y = if (month <= 2) year - 1 else year
    val era = (if (y >= 0) y else y - 399) / 400
    val yoe = y - era * 400
    val mp = (month + 9) % 12
    val doy = (153 * mp + 2) / 5 + day - 1
    val doe = yoe * 365 + yoe / 4 - yoe / 100 + doy
    return era * 146_097L + doe - 719_468L
}

/** A calendar day in a given zone. [month] is 1..12. */
data class LocalDay(val year: Int, val month: Int, val day: Int) {
    val key: Int get() = year * 10_000 + month * 100 + day
}

/** A time zone as far as the inbox needs it: how far local time is ahead of UTC at a moment. */
fun interface Zone { fun offsetMillis(epochMs: Long): Long }

/** The phone's own zone. */
expect fun systemZone(): Zone

private const val DAY_MS = 86_400_000L

private fun localMillis(epochMs: Long, zone: Zone): Long = epochMs + zone.offsetMillis(epochMs)

fun localDay(epochMs: Long, zone: Zone): LocalDay = civilFromDays(localMillis(epochMs, zone).floorDiv(DAY_MS))

/** The reverse of [daysFromCivil], from the same author. */
private fun civilFromDays(days: Long): LocalDay {
    val z = days + 719_468L
    val era = z.floorDiv(146_097L)
    val doe = (z - era * 146_097L).toInt()
    val yoe = (doe - doe / 1_460 + doe / 36_524 - doe / 146_096) / 365
    val doy = doe - (365 * yoe + yoe / 4 - yoe / 100)
    val mp = (5 * doy + 2) / 153
    val month = if (mp < 10) mp + 3 else mp - 9
    return LocalDay((yoe + era * 400).toInt() + (if (month <= 2) 1 else 0), month, doy - (153 * mp + 2) / 5 + 1)
}

private fun twoDigits(n: Int): String = n.toString().padStart(2, '0')

/** "14:20" in [zone]. */
fun clockText(epochMs: Long, zone: Zone): String {
    val minutes = (localMillis(epochMs, zone).mod(DAY_MS) / 60_000L).toInt()
    return "${twoDigits(minutes / 60)}:${twoDigits(minutes % 60)}"
}

/** How a day reads relative to today: the UI turns it into "Bu gün", "Dünən" or "12 noyabr". */
sealed interface DayLabel {
    data object Today : DayLabel
    data object Yesterday : DayLabel
    /** [showYear] is false within the current year. */
    data class Date(val day: LocalDay, val showYear: Boolean) : DayLabel
}

fun dayLabel(epochMs: Long, nowMs: Long, zone: Zone): DayLabel {
    val day = localDay(epochMs, zone)
    val today = localDay(nowMs, zone)
    if (day == today) return DayLabel.Today
    val yesterday = civilFromDays(daysFromCivil(today.year, today.month, today.day) - 1)
    if (day == yesterday) return DayLabel.Yesterday
    return DayLabel.Date(day, showYear = day.year != today.year)
}

/** The time column of an inbox row: a clock for today, "dünən" for yesterday, otherwise a date. */
sealed interface ListTime {
    data class Clock(val text: String) : ListTime
    data object Yesterday : ListTime
    data class Date(val day: LocalDay, val showYear: Boolean) : ListTime
}

fun listTime(epochMs: Long, nowMs: Long, zone: Zone): ListTime = when (val d = dayLabel(epochMs, nowMs, zone)) {
    DayLabel.Today -> ListTime.Clock(clockText(epochMs, zone))
    DayLabel.Yesterday -> ListTime.Yesterday
    is DayLabel.Date -> ListTime.Date(d.day, d.showYear)
}

/** "0:07", "1:00" for voice durations and the recording timer. */
fun durationText(totalSeconds: Int): String {
    val s = totalSeconds.coerceAtLeast(0)
    return "${s / 60}:${twoDigits(s % 60)}"
}
