package az.sifte.feature.profile

import az.sifte.core.network.ApiException
import org.junit.Assert.assertEquals
import org.junit.Test
import java.io.IOException

class ProfileErrorsTest {
    @Test fun `api codes map to friendly errors`() {
        assertEquals(ProfileError.NotFound, profileErrorOf(ApiException(404, "listing_not_found")))
        assertEquals(ProfileError.NotOwner, profileErrorOf(ApiException(403, "not_listing_owner")))
        assertEquals(ProfileError.SoldTextFrozen, profileErrorOf(ApiException(409, "listing_sold")))
        assertEquals(ProfileError.NotActive, profileErrorOf(ApiException(422, "listing_not_active")))
        assertEquals(ProfileError.PriceInvalid, profileErrorOf(ApiException(422, "invalid_price")))
        assertEquals(ProfileError.NameNotAllowed, profileErrorOf(ApiException(422, "name_not_allowed")))
        assertEquals(ProfileError.NameNotAllowed, profileErrorOf(ApiException(400, "name_not_allowed")))
        assertEquals(ProfileError.Blocked, profileErrorOf(ApiException(403, "user_blocked")))
        assertEquals(ProfileError.ImageTooLarge, profileErrorOf(ApiException(413, "file_too_large")))
        assertEquals(ProfileError.ImageType, profileErrorOf(ApiException(400, "unsupported_media_type")))
        assertEquals(ProfileError.VerificationPending, profileErrorOf(ApiException(409, "verification_pending")))
        assertEquals(ProfileError.AccountTooNew, profileErrorOf(ApiException(403, "account_too_new")))
        assertEquals(ProfileError.PaymentUnavailable, profileErrorOf(ApiException(503, "payment_provider_not_configured")))
        assertEquals(ProfileError.SessionGone, profileErrorOf(ApiException(404, "user_not_found")))
        assertEquals(ProfileError.PaymentFailed, profileErrorOf(ApiException(409, "payment_state_conflict")))
        assertEquals(ProfileError.ImageType, profileErrorOf(ApiException(400, "invalid_verification_key")))
    }

    @Test fun `unknown codes fall back on the status`() {
        assertEquals(ProfileError.RateLimited, profileErrorOf(ApiException(429, "too_many_requests")))
        assertEquals(ProfileError.TitleInvalid, profileErrorOf(ApiException(400, "validation_failed")))
        assertEquals(ProfileError.Unknown, profileErrorOf(ApiException(500, "unknown")))
    }

    @Test fun `io failures are network errors`() {
        assertEquals(ProfileError.Network, profileErrorOf(IOException("offline")))
        assertEquals(ProfileError.Unknown, profileErrorOf(IllegalStateException()))
    }

    @Test fun `every error has a message`() {
        ProfileError.entries.forEach { it.messageRes() }
    }
}
