package az.kendli.feature.listings

import org.junit.Assert.assertEquals
import org.junit.Assert.assertNull
import org.junit.Test

class SearchLogicTest {

    // Recent searches

    @Test
    fun addRecentPutsNewestFirst() {
        assertEquals(listOf("traktor", "alma"), addRecent(listOf("alma"), "traktor"))
    }

    @Test
    fun addRecentDedupesIgnoringCaseAndSpaces() {
        val list = listOf("alma", "Pomidor", "traktor")
        assertEquals(listOf("pomidor", "alma", "traktor"), addRecent(list, "  pomidor "))
    }

    @Test
    fun addRecentCollapsesInnerWhitespace() {
        assertEquals(listOf("qırmızı alma"), addRecent(emptyList(), "qırmızı   \n alma"))
    }

    @Test
    fun addRecentKeepsAtMostTen() {
        val list = (1..10).map { "q$it" }
        val next = addRecent(list, "yeni")
        assertEquals(RECENT_MAX, next.size)
        assertEquals("yeni", next.first())
        assertEquals("q9", next.last())
    }

    @Test
    fun addRecentIgnoresBlank() {
        assertEquals(listOf("alma"), addRecent(listOf("alma"), "   "))
    }

    @Test
    fun removeRecentIgnoresCase() {
        assertEquals(listOf("alma"), removeRecent(listOf("Traktor", "alma"), "traktor"))
    }

    // Highlighting

    @Test
    fun highlightPrefersWordStart() {
        // "al" occurs inside "Bal" first, but the word "alma" starts with it.
        assertEquals(4..5, highlightRange("Bal alma", "al"))
        assertEquals(0..2, highlightRange("Alma Quba", "alm"))
        assertEquals(6..9, highlightRange("Qızıl alma", "alma"))
    }

    @Test
    fun highlightFallsBackToAnyMatch() {
        assertEquals(2..4, highlightRange("pomidor", "mid"))
    }

    @Test
    fun highlightHandlesAzerbaijaniLettersWithoutShifting() {
        assertEquals(0..3, highlightRange("İnək satılır", "inək"))
        assertEquals(0..3, highlightRange("Əkin sahəsi", "əkin "))
    }

    @Test
    fun highlightReturnsNullWhenAbsentOrEmpty() {
        assertNull(highlightRange("traktor", "alma"))
        assertNull(highlightRange("traktor", "  "))
        assertNull(highlightRange("al", "alma"))
    }

    @Test
    fun mergeSuggestionsDedupesAndLimits() {
        val local = listOf(SuggestionRow("Pomidor", SuggestionKind.Recent))
        val remote = listOf(
            SuggestionRow("pomidor", SuggestionKind.Popular),
            SuggestionRow("pomidor şitili", SuggestionKind.Listing),
            SuggestionRow(" ", SuggestionKind.Listing),
        )
        val merged = mergeSuggestions(local, remote, max = 8)
        assertEquals(listOf("Pomidor", "pomidor şitili"), merged.map { it.text })
        assertEquals(1, mergeSuggestions(local, remote, max = 1).size)
    }

    @Test
    fun matchingRecentSkipsExactTypedText() {
        val rows = matchingRecent(listOf("alma", "qırmızı alma", "traktor"), "alma")
        assertEquals(listOf("qırmızı alma"), rows.map { it.text })
    }

    @Test
    fun unknownKindReadsAsListing() {
        assertEquals(SuggestionKind.Listing, SuggestionKind.of("weird"))
        assertEquals(SuggestionKind.Type, SuggestionKind.of("type"))
    }

    // Did you mean

    @Test
    fun noResultsReplacesWithCorrection() {
        assertEquals(DidYouMeanLine.Replaced("pamidor", "pomidor"), didYouMeanLine("pamidor", "pomidor", total = 0))
    }

    @Test
    fun fewResultsSuggestsCorrection() {
        assertEquals(DidYouMeanLine.Suggest("pomidor"), didYouMeanLine("pamidor", "pomidor", total = 2))
    }

    @Test
    fun enoughResultsSaysNothing() {
        assertEquals(DidYouMeanLine.None, didYouMeanLine("pamidor", "pomidor", total = FEW_RESULTS))
    }

    @Test
    fun missingOrSameCorrectionSaysNothing() {
        assertEquals(DidYouMeanLine.None, didYouMeanLine("pomidor", null, total = 0))
        assertEquals(DidYouMeanLine.None, didYouMeanLine("pomidor", " ", total = 0))
        assertEquals(DidYouMeanLine.None, didYouMeanLine("Pomidor", "pomidor", total = 0))
    }

    @Test
    fun forcedOriginalNeverReplacesAgain() {
        assertEquals(DidYouMeanLine.Suggest("pomidor"), didYouMeanLine("pamidor", "pomidor", total = 0, forcedOriginal = true))
    }
}
