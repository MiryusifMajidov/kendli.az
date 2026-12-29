package az.sifte.feature.inbox.logic

import az.sifte.feature.inbox.data.ConversationDto
import az.sifte.core.network.SifteJson
import az.sifte.core.network.ApiException
import java.io.IOException
import java.net.UnknownHostException
import org.junit.Assert.assertEquals
import org.junit.Assert.assertNull
import org.junit.Test

class InboxRulesTest {

    @Test fun `notifications open the right screen`() {
        val listing = mapOf("listingId" to "L1")
        assertEquals(NotificationTarget.Listing("L1"), notificationTarget("listing_approved", listing))
        assertEquals(NotificationTarget.Listing("L1"), notificationTarget("comment", listing + ("commentId" to "C1")))
        assertEquals(NotificationTarget.Listing("L1"), notificationTarget("price_dropped", listing))
        assertEquals(NotificationTarget.EditListing("L1"), notificationTarget("listing_rejected", listing))
        assertEquals(NotificationTarget.Chat("K1"), notificationTarget("message", mapOf("conversationId" to "K1", "messageId" to "M1")))
        assertEquals(NotificationTarget.Profile, notificationTarget("promotion_expiring", listing))
        assertEquals(NotificationTarget.Profile, notificationTarget("payment_succeeded", mapOf("paymentId" to "P")))
        assertEquals(NotificationTarget.Verify, notificationTarget("verification", emptyMap()))
        assertEquals(NotificationTarget.SavedSearches, notificationTarget("saved_search", mapOf("savedSearchId" to "S")))
    }

    @Test fun `notifications without ids do not navigate`() {
        assertNull(notificationTarget("comment", emptyMap()))
        assertNull(notificationTarget("message", mapOf("conversationId" to " ")))
        assertNull(notificationTarget("something_new", emptyMap()))
        assertEquals(NotificationTarget.Listing("L"), notificationTarget("something_new", mapOf("listingId" to "L")))
    }

    @Test fun `notification kinds`() {
        assertEquals(NotificationKind.Listing, notificationKind("listing_moved"))
        assertEquals(NotificationKind.Message, notificationKind("message"))
        assertEquals(NotificationKind.Other, notificationKind("x"))
    }

    @Test fun `api codes map to friendly errors`() {
        assertEquals(InboxError.Blocked, inboxErrorOf(ApiException(403, "blocked")))
        assertEquals(InboxError.ConversationNotFound, inboxErrorOf(ApiException(404, "conversation_not_found")))
        assertEquals(InboxError.UserUnavailable, inboxErrorOf(ApiException(403, "user_unavailable")))
        assertEquals(InboxError.AccountBlocked, inboxErrorOf(ApiException(403, "account_blocked")))
        assertEquals(InboxError.TooFast, inboxErrorOf(ApiException(429, "rate_limited")))
        assertEquals(InboxError.ContactLimit, inboxErrorOf(ApiException(429, "contact_rate_limited")))
        assertEquals(InboxError.ListingGone, inboxErrorOf(ApiException(404, "listing_not_found")))
        assertEquals(InboxError.VoiceTooLong, inboxErrorOf(ApiException(413, "file_too_large")))
        assertEquals(InboxError.VoiceUnsupported, inboxErrorOf(ApiException(400, "unsupported_media_type")))
        assertEquals(InboxError.UploadLimit, inboxErrorOf(ApiException(429, "upload_limit_exceeded")))
        assertEquals(InboxError.SignedOut, inboxErrorOf(ApiException(401, "unknown")))
        assertEquals(InboxError.TooFast, inboxErrorOf(ApiException(429, "unknown")))
        assertEquals(InboxError.Generic, inboxErrorOf(ApiException(500, "unknown")))
    }

    @Test fun `connection problems are network errors`() {
        assertEquals(InboxError.Network, inboxErrorOf(UnknownHostException("api")))
        assertEquals(InboxError.Network, inboxErrorOf(RuntimeException(IOException("reset"))))
        assertEquals(InboxError.Generic, inboxErrorOf(IllegalStateException("bug")))
    }

    @Test fun `jwt subject is read from the token payload`() {
        // {"sub":"5b1f0c2e-0000-4000-8000-000000000001","iat":1}
        val payload = "eyJzdWIiOiI1YjFmMGMyZS0wMDAwLTQwMDAtODAwMC0wMDAwMDAwMDAwMDEiLCJpYXQiOjF9"
        assertEquals("5b1f0c2e-0000-4000-8000-000000000001", jwtSubject("eyJhbGciOiJIUzI1NiJ9.$payload.sig"))
        assertNull(jwtSubject(null))
        assertNull(jwtSubject("not-a-jwt"))
        assertNull(jwtSubject("a.!!!.c"))
    }

    @Test fun `base64url decoding handles every padding length`() {
        assertEquals("f", decodeBase64Url("Zg")!!.decodeToString())
        assertEquals("fo", decodeBase64Url("Zm8")!!.decodeToString())
        assertEquals("foo", decodeBase64Url("Zm9v")!!.decodeToString())
        assertEquals("foob", decodeBase64Url("Zm9vYg==")!!.decodeToString())
        assertEquals("ü?", decodeBase64Url("w7w_")!!.decodeToString())
    }

    @Test fun `ready replies fit the side of the chat`() {
        assertEquals(listOf(QuickReply.StillSelling, QuickReply.SendAddress), quickReplies(isSeller = true, phoneLogin = false))
        assertEquals(listOf(QuickReply.StillSelling, QuickReply.SendAddress, QuickReply.CallMe), quickReplies(isSeller = true, phoneLogin = true))
        assertEquals(listOf(QuickReply.IsItStillSold, QuickReply.WhereToSee), quickReplies(isSeller = false, phoneLogin = true))
        assertEquals(emptyList<QuickReply>(), quickReplies(isSeller = null, phoneLogin = true))
    }

    @Test fun `the role is unknown when an older server does not send it`() {
        fun role(extra: String) = SifteJson.decodeFromString<ConversationDto>(
            """{"id":"c","listing":{"id":"l"},"otherParty":{"id":"u"}$extra}""",
        ).isSeller
        assertNull(role(""))
        assertEquals(false, role(""","isSeller":false"""))
        assertEquals(true, role(""","isSeller":true"""))
    }

    @Test fun `a seller without a number`() {
        assertEquals(InboxError.NoPhone, inboxErrorOf(ApiException(404, "no_phone")))
    }
}
