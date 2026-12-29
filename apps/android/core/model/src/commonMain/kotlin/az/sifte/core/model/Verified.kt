package az.sifte.core.model

/**
 * The one rule for the blue mark: level 2 means a moderator checked the person's ID. Level 1 (30 days without an
 * upheld report) is given automatically and shows nothing.
 */
fun isVerified(level: Int): Boolean = level >= 2
