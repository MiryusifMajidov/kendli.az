package az.kendli.feature.post

import androidx.compose.runtime.staticCompositionLocalOf
import androidx.compose.ui.focus.FocusRequester
import androidx.compose.ui.geometry.Offset
import kotlin.math.abs

/**
 * Keyboard "Next" order for the wizard's text fields: top to bottom as they sit on screen
 * (title → area → price → description), skipping chips and switches in between.
 */
internal class FocusChain {
    private val positions = mutableMapOf<FocusRequester, Offset>()

    fun place(field: FocusRequester, position: Offset) {
        positions[field] = position
    }

    fun remove(field: FocusRequester) {
        positions.remove(field)
    }

    /** The field after [from] in reading order, or null when [from] is the last one. */
    fun next(from: FocusRequester): FocusRequester? {
        val me = positions[from] ?: return null
        return positions.entries
            .filter { (field, p) -> field != from && (p.y > me.y + ROW_TOLERANCE || (abs(p.y - me.y) <= ROW_TOLERANCE && p.x > me.x)) }
            .minWithOrNull(compareBy<Map.Entry<FocusRequester, Offset>>({ it.value.y }, { it.value.x }))
            ?.key
    }

    private companion object {
        const val ROW_TOLERANCE = 2f
    }
}

internal val LocalFocusChain = staticCompositionLocalOf<FocusChain?> { null }
