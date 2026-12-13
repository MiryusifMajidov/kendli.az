package az.kendli.feature.listings

/** What is on screen is refreshed in the background once it is older than this. */
const val STALE_AFTER_MS: Long = 2 * 60 * 1000L

/**
 * True when data loaded at [loadedAt] (epoch millis; 0 = not loaded yet) should be refreshed at [now].
 * A clock that moved backwards also counts as stale, so a wrong phone clock cannot freeze the screen.
 */
fun isStale(loadedAt: Long, now: Long, maxAgeMs: Long = STALE_AFTER_MS): Boolean =
    loadedAt > 0L && (now - loadedAt > maxAgeMs || now < loadedAt)
