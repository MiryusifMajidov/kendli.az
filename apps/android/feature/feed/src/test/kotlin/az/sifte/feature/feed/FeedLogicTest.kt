package az.sifte.feature.feed

import az.sifte.core.model.Category
import az.sifte.core.model.ListingCard
import az.sifte.feature.feed.data.CommentAuthor
import az.sifte.feature.feed.data.Engagement
import az.sifte.feature.feed.data.FeedComment
import az.sifte.feature.feed.data.FeedFull
import az.sifte.feature.feed.data.FeedListingInfo
import az.sifte.feature.feed.data.FeedPhoto
import az.sifte.feature.feed.data.FeedSeller
import az.sifte.feature.feed.data.Reaction
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Test

class FeedLogicTest {

    private fun card(id: String) = ListingCard(id = id, category = Category.Land, dealType = "sale", title = "T$id")

    @Test fun largerPhotoSwapsTheSizeSegment() {
        assertEquals("/media/listings/a/b/960.webp", largerPhoto("/media/listings/a/b/400.webp"))
        assertEquals("https://cdn.x/k/960.webp?v=2", largerPhoto("https://cdn.x/k/400.webp?v=2"))
    }

    @Test fun largerPhotoLeavesOtherUrlsAlone() {
        assertEquals("/media/x/1600.webp", largerPhoto("/media/x/1600.webp"))
        assertEquals("/media/400.webp.bak", largerPhoto("/media/400.webp.bak"))
        assertNull(largerPhoto(null))
    }

    @Test fun prefetchStartsThreeFromTheEnd() {
        assertFalse(shouldPrefetch(index = 16, size = 20, hasMore = true, loadingMore = false))
        assertTrue(shouldPrefetch(index = 17, size = 20, hasMore = true, loadingMore = false))
        assertTrue(shouldPrefetch(index = 19, size = 20, hasMore = true, loadingMore = false))
        assertFalse(shouldPrefetch(index = 19, size = 20, hasMore = false, loadingMore = false))
        assertFalse(shouldPrefetch(index = 19, size = 20, hasMore = true, loadingMore = true))
        assertFalse(shouldPrefetch(index = 0, size = 0, hasMore = true, loadingMore = false))
    }

    @Test fun appendUniqueSkipsRepeatedListings() {
        val merged = appendUnique(listOf(card("1"), card("2")), listOf(card("2"), card("3"), card("3")))
        assertEquals(listOf("1", "2", "3"), merged.map { it.id })
    }

    @Test fun toggleMovesFlagAndCounter() {
        val r = Reactions(likes = 3, saves = 0, liked = false, saved = false)
        val liked = r.toggle(Reaction.Like)
        assertTrue(liked.liked)
        assertEquals(4, liked.likes)
        val back = liked.toggle(Reaction.Like)
        assertEquals(r, back)
        val saved = r.toggle(Reaction.Save)
        assertTrue(saved.isOn(Reaction.Save))
        assertEquals(1, saved.saves)
        assertFalse(saved.isOn(Reaction.Like))
    }

    @Test fun countersNeverGoBelowZero() {
        assertEquals(0, Reactions(likes = 0, liked = true).toggle(Reaction.Like).likes)
        assertEquals(0, Reactions(comments = 0).withComments(-1).comments)
        assertEquals(2, Reactions(comments = 1).withComments(1).comments)
    }

    @Test fun engagementMapsToReactions() {
        val r = Engagement(likes = 5, saves = 2, comments = 7, likedByMe = true, savedByMe = false).toReactions()
        assertEquals(Reactions(likes = 5, saves = 2, comments = 7, liked = true, saved = false), r)
    }

    @Test fun fullMapsToDetailsWithMediumPhotos() {
        val full = FeedFull(
            listing = FeedListingInfo(id = "l", title = "Torpaq", description = "  Su var  ", lang = "az"),
            isOwner = true,
            photos = listOf(
                FeedPhoto("p1", mapOf("400" to "/a/400.webp", "960" to "/a/960.webp", "1600" to "/a/1600.webp")),
                FeedPhoto("p2", mapOf("400" to "/b/400.webp")),
                FeedPhoto("p3", emptyMap()),
            ),
            seller = FeedSeller(id = "u", name = " ", avatarUrl = "/m/u.webp", verifiedLevel = 2),
        )
        val d = full.toDetails()
        assertEquals(listOf("/a/960.webp", "/b/400.webp"), d.photos)
        assertEquals("Su var", d.description)
        assertNull(d.sellerName)
        assertTrue(d.sellerVerified)
        assertTrue(d.isOwner)
    }

    @Test fun verifiedNeedsLevelTwo() {
        assertFalse(isVerified(0))
        assertFalse(isVerified(1))
        assertTrue(isVerified(2))
    }

    @Test fun shareTextHasTitleAndLink() {
        assertEquals("Traktor\nhttps://sifte.az/elan/abc", shareText("Traktor", "abc"))
    }

    @Test fun commentValidationFollowsTheApi() {
        assertTrue(commentInputValid("Salam"))
        assertTrue(commentInputValid("  Salam  "))
        assertTrue(commentInputValid("Sətir 1\nSətir 2"))
        assertFalse(commentInputValid("   "))
        assertFalse(commentInputValid("a".repeat(501)))
        assertTrue(commentInputValid("a".repeat(500)))
        assertFalse(commentInputValid("ab\u0007c"))
    }

    @Test fun deleteRules() {
        val mine = FeedComment("c1", "x", author = CommentAuthor(id = "me"))
        val other = FeedComment("c2", "x", author = CommentAuthor(id = "other"))
        assertTrue(canDeleteComment(mine, myId = "me", isListingOwner = false))
        assertFalse(canDeleteComment(other, myId = "me", isListingOwner = false))
        assertTrue(canDeleteComment(other, myId = "me", isListingOwner = true))
        assertFalse(canDeleteComment(mine, myId = null, isListingOwner = false))
    }

    @Test fun reportRules() {
        val mine = FeedComment("c1", "x", author = CommentAuthor(id = "me"))
        val other = FeedComment("c2", "x", author = CommentAuthor(id = "other"))
        val gone = FeedComment("c3", "x", author = CommentAuthor(deleted = true))
        assertFalse(canReportComment(mine, "me"))
        assertTrue(canReportComment(other, "me"))
        assertTrue(canReportComment(other, null))
        assertFalse(canReportComment(gone, "me"))
    }

    @Test fun compactCounts() {
        assertEquals("0", compactCount(0))
        assertEquals("9999", compactCount(9_999))
        assertEquals("10K", compactCount(10_000))
        assertEquals("125K", compactCount(125_400))
        assertEquals("2M", compactCount(2_500_000))
    }

    @Test fun shortDates() {
        assertEquals("14.12.2026", shortDate("2026-12-14T09:30:00.000Z"))
        assertNull(shortDate(null))
        assertNull(shortDate("yesterday"))
    }

    @Test fun translationTargetFollowsAppLanguage() {
        assertEquals("ru", translationTarget("ru"))
        assertEquals("az", translationTarget("az"))
        assertEquals("az", translationTarget("en"))
        assertEquals("az", translationTarget(""))
    }

    @Test fun seenListingsCountOnce() {
        val seen = SeenListings()
        assertTrue(seen.markSeen("a"))
        assertFalse(seen.markSeen("a"))
        assertTrue(seen.markSeen("b"))
    }

    @Test fun `the rail calls a seller with a number and writes to the others`() {
        fun details(seller: String, isOwner: Boolean = false) = az.sifte.core.network.SifteJson.decodeFromString(
            FeedFull.serializer(), """{"listing":{"id":"1","title":"Alma"},"isOwner":$isOwner,"seller":{"id":"2"$seller}}""",
        ).toDetails()
        assertEquals(RailContact.Chat, railContact(null))
        assertEquals(RailContact.Call, railContact(details(""","hasPhone":true""")))
        assertEquals(RailContact.Call, railContact(details("")))
        assertEquals(RailContact.Chat, railContact(details(""","hasPhone":false""")))
        assertEquals(null, railContact(details(""","hasPhone":false""", isOwner = true)))
    }
}
