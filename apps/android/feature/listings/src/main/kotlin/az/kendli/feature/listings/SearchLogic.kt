package az.kendli.feature.listings

/*
 * Pure rules of the search screen (no Android), kept apart so they are unit tested:
 * recent searches, suggestion highlighting and merging, and the "did you mean" line.
 */

/** At most this many recent searches are kept on the phone. */
const val RECENT_MAX = 10

/** Suggestions are asked for from this many typed characters. */
const val SUGGEST_MIN_CHARS = 2

/** Pause in typing before suggestions are fetched. */
const val SUGGEST_DEBOUNCE_MS = 200L

/** Rows shown under the search field while typing. */
const val SUGGEST_MAX_ROWS = 8

/** Fewer results than this (but some) offer the corrected word as a hint instead of replacing the search. */
const val FEW_RESULTS = 3

/** Trims and collapses inner whitespace (also removes new lines), max 100 characters like the API. */
fun normalizeQuery(text: String): String = text.trim().split(Regex("\\s+")).filter { it.isNotEmpty() }.joinToString(" ").take(100)

private fun sameQuery(a: String, b: String) = a.equals(b, ignoreCase = true)

/** [query] goes to the top; an earlier copy (any letter case) is dropped; blank queries are ignored; at most [max] kept. */
fun addRecent(list: List<String>, query: String, max: Int = RECENT_MAX): List<String> {
    val q = normalizeQuery(query)
    if (q.isEmpty()) return list.take(max)
    return (listOf(q) + list.filterNot { sameQuery(it, q) }).take(max)
}

fun removeRecent(list: List<String>, query: String): List<String> = list.filterNot { sameQuery(it, query) }

/** Kinds of the suggest contract; unknown kinds read as a listing title. */
enum class SuggestionKind(val api: String) {
    Listing("listing"), Type("type"), Popular("popular"), Recent("recent");

    companion object { fun of(api: String?) = entries.firstOrNull { it.api == api } ?: Listing }
}

/** One row under the search field. */
data class SuggestionRow(
    val text: String,
    val kind: SuggestionKind,
    val category: String? = null,
    val typeId: Int? = null,
)

/**
 * Where the typed text appears in [text], for bold highlighting: a match at the start of a word wins,
 * otherwise the first match anywhere; null when absent. Letter case is ignored per character, so
 * "İ"/"i" and "Ə"/"ə" match without changing the string length.
 */
fun highlightRange(text: String, typed: String): IntRange? {
    val q = typed.trim()
    if (q.isEmpty() || q.length > text.length) return null
    var firstAny = -1
    for (i in 0..text.length - q.length) {
        if (text.regionMatches(i, q, 0, q.length, ignoreCase = true)) {
            if (i == 0 || !text[i - 1].isLetterOrDigit()) return i until i + q.length
            if (firstAny < 0) firstAny = i
        }
    }
    return if (firstAny >= 0) firstAny until firstAny + q.length else null
}

/** Recent searches that contain what is typed (newest first), for the suggestion list. */
fun matchingRecent(recent: List<String>, typed: String, max: Int = 3): List<SuggestionRow> {
    val q = normalizeQuery(typed)
    if (q.isEmpty()) return emptyList()
    return recent.filter { highlightRange(it, q) != null && !sameQuery(it, q) }.take(max).map { SuggestionRow(it, SuggestionKind.Recent) }
}

/** Local rows first, then the server's; one row per text (any letter case), at most [max]. */
fun mergeSuggestions(local: List<SuggestionRow>, remote: List<SuggestionRow>, max: Int = SUGGEST_MAX_ROWS): List<SuggestionRow> {
    val seen = HashSet<String>()
    return (local + remote)
        .filter { it.text.isNotBlank() && seen.add(it.text.trim().lowercase()) }
        .take(max)
}

/** What to say about a possible misspelling above the results. */
sealed interface DidYouMeanLine {
    data object None : DidYouMeanLine

    /** Nothing was found for [original]; the results shown are for [corrected], with a link back to [original]. */
    data class Replaced(val original: String, val corrected: String) : DidYouMeanLine

    /** A few results were found; offer [corrected] as a tappable hint. */
    data class Suggest(val corrected: String) : DidYouMeanLine
}

/**
 * Chooses the line for [query] given the server's [didYouMean] and how many results the query found.
 * [forcedOriginal] is true after the user tapped "search the original word": never replace again.
 */
fun didYouMeanLine(query: String, didYouMean: String?, total: Int, forcedOriginal: Boolean = false): DidYouMeanLine {
    val q = normalizeQuery(query)
    val corrected = didYouMean?.let(::normalizeQuery).orEmpty()
    if (q.isEmpty() || corrected.isEmpty() || sameQuery(q, corrected)) return DidYouMeanLine.None
    return when {
        total == 0 && !forcedOriginal -> DidYouMeanLine.Replaced(q, corrected)
        total < FEW_RESULTS -> DidYouMeanLine.Suggest(corrected)
        else -> DidYouMeanLine.None
    }
}
