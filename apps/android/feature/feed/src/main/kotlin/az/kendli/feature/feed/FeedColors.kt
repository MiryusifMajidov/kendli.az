package az.kendli.feature.feed

import androidx.compose.ui.graphics.Color

/** Colours used only by the full-screen feed (over photos). */
internal object FeedColors {
    /** Filled heart of a liked listing: a clean, bright red that reads on any photo. */
    val Like = Color(0xFFFF3B5C)

    /** Filled bookmark of a saved listing (warm wheat yellow). */
    val Saved = Color(0xFFFFC83D)

    /** Subtle dark translucent circle behind the rail icons. */
    val RailCircle = Color.Black.copy(alpha = 0.32f)
}
