package az.kendli.feature.detail

import az.kendli.feature.detail.data.Comment
import az.kendli.feature.detail.data.CommentAuthor
import az.kendli.feature.detail.data.Engagement
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Test

class DetailLogicTest {
    private fun comment(id: String, authorId: String? = "a", deleted: Boolean = false) =
        Comment(id = id, body = "salam", author = CommentAuthor(id = authorId, deleted = deleted))

    @Test fun `like and save toggles keep counts consistent`() {
        val e = Engagement(likes = 3, saves = 1)
        assertEquals(Engagement(likes = 4, saves = 1, likedByMe = true), e.withLike(true))
        assertEquals(e, e.withLike(false))
        assertEquals(e, e.withLike(true).withLike(false))
        assertEquals(Engagement(likes = 3, saves = 2, savedByMe = true), e.withSave(true))
        assertEquals(0, Engagement(likes = 0, likedByMe = true).withLike(false).likes)
    }

    @Test fun `merging comment pages skips duplicates`() {
        val merged = mergeComments(listOf(comment("1"), comment("2")), listOf(comment("2"), comment("3")))
        assertEquals(listOf("1", "2", "3"), merged.map { it.id })
    }

    @Test fun `authors and listing owners can delete comments`() {
        assertTrue(canDeleteComment("a", comment("1", authorId = "a"), viewerOwnsListing = false))
        assertTrue(canDeleteComment("owner", comment("1", authorId = "a"), viewerOwnsListing = true))
        assertFalse(canDeleteComment("b", comment("1", authorId = "a"), viewerOwnsListing = false))
        assertFalse(canDeleteComment(null, comment("1", authorId = "a"), viewerOwnsListing = true))
        assertFalse(canDeleteComment("b", comment("1", authorId = null, deleted = true), viewerOwnsListing = false))
    }

    @Test fun `own and deleted-account comments cannot be reported`() {
        assertTrue(canReportComment("b", comment("1", authorId = "a")))
        assertTrue(canReportComment(null, comment("1", authorId = "a")))
        assertFalse(canReportComment("a", comment("1", authorId = "a")))
        assertFalse(canReportComment("b", comment("1", authorId = null, deleted = true)))
    }

    @Test fun `comment drafts must have text and fit 500 characters`() {
        assertFalse(commentIsSendable("   "))
        assertTrue(commentIsSendable(" Qiymətdə endirim olar? "))
        assertTrue(commentIsSendable("a".repeat(500)))
        assertFalse(commentIsSendable("a".repeat(501)))
    }

    @Test fun `report reasons per target`() {
        assertEquals(7, reasonsFor("listing").size)
        assertFalse(ReportReason.Sold in reasonsFor("user"))
        assertTrue(ReportReason.Fake in reasonsFor("user"))
        assertEquals(listOf(ReportReason.Fraud, ReportReason.Offensive, ReportReason.Other), reasonsFor("comment"))
        assertEquals(reasonsFor("comment"), reasonsFor("message"))
    }

    @Test fun `report reason codes match the API enum`() {
        assertEquals(
            listOf("fraud", "fake", "sold", "wrong_price", "wrong_category", "offensive", "other"),
            ReportReason.entries.map { it.api },
        )
    }

    @Test fun `report validation`() {
        assertEquals(ReportProblem.NoReason, validateReport(null, ""))
        assertEquals(ReportProblem.NoteTooLong, validateReport(ReportReason.Fraud, "x".repeat(501)))
        assertNull(validateReport(ReportReason.Fraud, ""))
        assertNull(validateReport(ReportReason.Other, "  " + "x".repeat(500) + "  "))
        assertNull(reportNoteOrNull("   "))
        assertEquals("pul istədi", reportNoteOrNull("  pul istədi "))
    }
}
