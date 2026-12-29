package az.sifte.feature.auth

import java.io.IOException
import org.junit.Assert.assertEquals
import org.junit.Test

class AuthErrorsTest {

    @Test fun `parseError reads code and the extra numbers`() {
        val e = parseError(401, """{"code":"otp_invalid","attemptsLeft":2}""")
        assertEquals(401, e.status)
        assertEquals("otp_invalid", e.code)
        assertEquals(2, e.attemptsLeft)

        val c = parseError(429, """{"code":"otp_cooldown","retryAfter":37}""")
        assertEquals(37, c.retryAfter)
    }

    @Test fun `parseError survives empty or broken bodies`() {
        assertEquals("unknown", parseError(500, null).code)
        assertEquals("unknown", parseError(502, "<html>Bad gateway</html>").code)
    }

    @Test fun `every API code maps to a screen error`() {
        fun map(status: Int, body: String) = authErrorOf(parseError(status, body))
        assertEquals(AuthError.PhoneInvalid, map(400, """{"code":"phone_invalid"}"""))
        assertEquals(AuthError.Cooldown(37), map(429, """{"code":"otp_cooldown","retryAfter":37}"""))
        assertEquals(AuthError.Cooldown(ResendCountdown.DEFAULT_SECONDS), map(429, """{"code":"otp_cooldown","retryAfter":-2}"""))
        assertEquals(AuthError.RateLimited, map(429, """{"code":"otp_rate_limited"}"""))
        assertEquals(AuthError.CodeInvalid(1), map(401, """{"code":"otp_invalid","attemptsLeft":1}"""))
        assertEquals(AuthError.CodeInvalid(null), map(401, """{"code":"otp_invalid"}"""))
        assertEquals(AuthError.CodeExpired, map(401, """{"code":"otp_expired"}"""))
        assertEquals(AuthError.TooManyAttempts, map(401, """{"code":"otp_too_many_attempts"}"""))
        assertEquals(AuthError.Blocked, map(403, """{"code":"account_blocked"}"""))
        assertEquals(AuthError.NameNotAllowed, map(422, """{"code":"name_not_allowed"}"""))
        assertEquals(AuthError.RateLimited, map(429, """{"message":"ThrottlerException"}"""))
        assertEquals(AuthError.Unknown, map(500, """{"code":"internal"}"""))
    }

    @Test fun `no connection is a network error`() {
        assertEquals(AuthError.Network, authErrorOf(AuthNetworkException(IOException("offline"))))
        assertEquals(AuthError.Unknown, authErrorOf(IllegalStateException()))
    }

    @Test fun `google sign-in errors`() {
        assertEquals(AuthError.GoogleFailed, accountErrorOf(AuthApiException(401, "google_token_invalid")))
        assertEquals(AuthError.GoogleFailed, accountErrorOf(AuthApiException(503, "google_unavailable")))
        assertEquals(AuthError.LoginDisabled, accountErrorOf(AuthApiException(404, "google_login_disabled")))
        assertEquals(AuthError.Blocked, accountErrorOf(AuthApiException(403, "account_blocked")))
        assertEquals(AuthError.GoogleRateLimited, accountErrorOf(AuthApiException(429, "unknown")))
        assertEquals(AuthError.LoginDisabled, authErrorOf(AuthApiException(404, "phone_login_disabled")))
    }
}
