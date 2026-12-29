package az.sifte.feature.feed

import az.sifte.core.network.ApiException
import kotlinx.coroutines.CancellationException
import kotlinx.coroutines.test.runTest
import org.junit.Assert.assertEquals
import org.junit.Assert.assertTrue
import org.junit.Assert.fail
import org.junit.Test
import java.io.IOException

class FeedErrorsTest {

    @Test fun apiCodesMapToMessages() {
        assertEquals(FeedMessage.NotFound, messageOf(ApiException(404, "listing_not_found")))
        assertEquals(FeedMessage.ContactRateLimited, messageOf(ApiException(429, "contact_rate_limited")))
        assertEquals(FeedMessage.RateLimited, messageOf(ApiException(429, "rate_limited")))
        assertEquals(FeedMessage.ConversationRateLimited, messageOf(ApiException(429, "conversation_rate_limited")))
        assertEquals(FeedMessage.Blocked, messageOf(ApiException(403, "user_blocked")))
        assertEquals(FeedMessage.NotActive, messageOf(ApiException(409, "listing_not_active")))
        assertEquals(FeedMessage.CommentGone, messageOf(ApiException(404, "comment_not_found")))
        assertEquals(FeedMessage.Forbidden, messageOf(ApiException(403, "forbidden")))
        assertEquals(FeedMessage.Invalid, messageOf(ApiException(400, "validation_failed")))
        assertEquals(FeedMessage.TranslationUnavailable, messageOf(ApiException(503, "translation_unavailable")))
    }

    @Test fun unknownCodesFallBackToStatus() {
        assertEquals(FeedMessage.SignIn, messageOf(ApiException(401, "unknown")))
        assertEquals(FeedMessage.NotFound, messageOf(ApiException(404, "unknown")))
        assertEquals(FeedMessage.RateLimited, messageOf(ApiException(429, "unknown")))
        assertEquals(FeedMessage.Unknown, messageOf(ApiException(500, "unknown")))
    }

    @Test fun networkAndOtherFailures() {
        assertEquals(FeedMessage.Network, messageOf(IOException("offline")))
        assertEquals(FeedMessage.Unknown, messageOf(IllegalStateException()))
    }

    @Test fun anyTranslate503MeansNotWorkingYet() {
        assertEquals(FeedMessage.TranslationUnavailable, translateMessageOf(ApiException(503, "unknown")))
        assertEquals(FeedMessage.RateLimited, translateMessageOf(ApiException(429, "rate_limited")))
    }

    @Test fun attemptWrapsFailuresButNotCancellation() = runTest {
        assertEquals(2, attempt { 1 + 1 }.getOrThrow())
        assertTrue(attempt { throw IOException() }.exceptionOrNull() is IOException)
        try {
            attempt { throw CancellationException("stop") }
            fail("cancellation must propagate")
        } catch (expected: CancellationException) {
            assertEquals("stop", expected.message)
        }
    }

    @Test fun `a seller without a number is not a missing listing`() {
        assertEquals(FeedMessage.NoPhone, messageOf(ApiException(404, "no_phone")))
    }
}
