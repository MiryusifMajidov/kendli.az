package az.kendli.feature.auth

/** Pure reducer of the "send a new code in N seconds" timer. */
object ResendCountdown {
    /** Used when the API does not say how long to wait. Matches the API's resend cooldown. */
    const val DEFAULT_SECONDS = 60

    /** Starts the timer from the API's seconds; missing or negative values fall back to the default. */
    fun start(seconds: Int?): Int = when {
        seconds == null -> DEFAULT_SECONDS
        seconds < 0 -> DEFAULT_SECONDS
        else -> seconds
    }

    /** One second passed. Never goes below zero. */
    fun tick(remaining: Int): Int = (remaining - 1).coerceAtLeast(0)

    fun canResend(remaining: Int): Boolean = remaining <= 0

    /** "1:05", "0:09": how the remaining time is shown on screen. */
    fun format(seconds: Int): String {
        val s = seconds.coerceAtLeast(0)
        return "${s / 60}:${(s % 60).toString().padStart(2, '0')}"
    }
}
