package az.sifte.feature.detail

import az.sifte.core.network.ApiException
import org.junit.Assert.assertEquals
import org.junit.Test
import java.io.IOException

class DetailErrorsTest {
    @Test fun `known API codes map to friendly errors`() {
        assertEquals(DetailError.ListingNotFound, detailErrorOf(ApiException(404, "listing_not_found")))
        assertEquals(DetailError.ListingNotFound, detailErrorOf(ApiException(404, "target_not_found")))
        assertEquals(DetailError.UserNotFound, detailErrorOf(ApiException(404, "user_not_found")))
        assertEquals(DetailError.AlreadyReported, detailErrorOf(ApiException(409, "already_reported")))
        assertEquals(DetailError.CannotReportSelf, detailErrorOf(ApiException(400, "cannot_report_self")))
        assertEquals(DetailError.ContactRateLimited, detailErrorOf(ApiException(429, "contact_rate_limited")))
        assertEquals(DetailError.ReportRateLimited, detailErrorOf(ApiException(429, "report_rate_limited")))
        assertEquals(DetailError.ConversationRateLimited, detailErrorOf(ApiException(429, "conversation_rate_limited")))
        assertEquals(DetailError.TranslationUnavailable, detailErrorOf(ApiException(503, "translation_unavailable")))
        assertEquals(DetailError.OwnListing, detailErrorOf(ApiException(403, "own_listing")))
        assertEquals(DetailError.ChatBlocked, detailErrorOf(ApiException(403, "blocked")))
        assertEquals(DetailError.AccountBlocked, detailErrorOf(ApiException(403, "account_blocked")))
        assertEquals(DetailError.SignInNeeded, detailErrorOf(ApiException(401, "auth_required")))
        assertEquals(DetailError.Invalid, detailErrorOf(ApiException(400, "validation_failed")))
    }

    @Test fun `unknown codes fall back on the HTTP status`() {
        assertEquals(DetailError.SignInNeeded, detailErrorOf(ApiException(401, "unknown")))
        assertEquals(DetailError.RateLimited, detailErrorOf(ApiException(429, "unknown")))
        assertEquals(DetailError.ListingNotFound, detailErrorOf(ApiException(404, "unknown")))
        assertEquals(DetailError.Unknown, detailErrorOf(ApiException(500, "unknown")))
    }

    @Test fun `network failures are network errors`() {
        assertEquals(DetailError.Network, detailErrorOf(IOException("offline")))
        assertEquals(DetailError.Network, detailErrorOf(RuntimeException(IOException("wrapped"))))
        assertEquals(DetailError.Unknown, detailErrorOf(IllegalStateException("bug")))
    }

    @Test fun `a seller without a number is not a missing listing`() {
        assertEquals(DetailError.NoPhone, detailErrorOf(ApiException(404, "no_phone")))
    }
}
