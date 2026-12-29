package az.sifte.feature.auth

/** An error from the auth endpoints, with the extra numbers the API sends next to `code`. */
class AuthApiException(
    val status: Int,
    val code: String,
    val retryAfter: Int? = null,
    val attemptsLeft: Int? = null,
) : Exception("$status $code")

/** Thrown when the request never reached the server (no internet, timeout). */
class AuthNetworkException(cause: Throwable) : Exception(cause)

/** What went wrong, in terms the screen can explain in plain words. */
sealed interface AuthError {
    data object PhoneInvalid : AuthError
    data class Cooldown(val seconds: Int) : AuthError
    data object RateLimited : AuthError
    data class CodeInvalid(val attemptsLeft: Int?) : AuthError
    data object CodeExpired : AuthError
    data object TooManyAttempts : AuthError
    data object Blocked : AuthError
    data object NameInvalid : AuthError
    /** A reserved name such as the site's own, or invisible characters. */
    data object NameNotAllowed : AuthError
    /** There is no Google account on this phone. */
    data object GoogleNoAccount : AuthError
    /** No Google Play services, or too old. */
    data object GoogleUnavailable : AuthError
    /** Google did not give a token, or the server could not accept it. */
    data object GoogleFailed : AuthError
    /** Too many Google or Apple sign-ins from here. */
    data object GoogleRateLimited : AuthError
    /** Apple did not give a token, or the server could not accept it. */
    data object AppleFailed : AuthError
    /** The server does not offer this way to sign in (any more). */
    data object LoginDisabled : AuthError
    data object Network : AuthError
    data object Unknown : AuthError
}

/** Maps an API or network failure to an [AuthError]. */
fun authErrorOf(error: Throwable): AuthError = when (error) {
    is AuthNetworkException -> AuthError.Network
    is AuthApiException -> when (error.code) {
        "phone_invalid" -> AuthError.PhoneInvalid
        "otp_cooldown" -> AuthError.Cooldown(ResendCountdown.start(error.retryAfter))
        "otp_rate_limited" -> AuthError.RateLimited
        "otp_invalid" -> AuthError.CodeInvalid(error.attemptsLeft?.coerceAtLeast(0))
        "otp_expired" -> AuthError.CodeExpired
        "otp_too_many_attempts" -> AuthError.TooManyAttempts
        "account_blocked" -> AuthError.Blocked
        "name_not_allowed" -> AuthError.NameNotAllowed
        "google_token_invalid", "google_unavailable" -> AuthError.GoogleFailed
        "apple_token_invalid", "apple_unavailable" -> AuthError.AppleFailed
        "google_login_disabled", "apple_login_disabled", "phone_login_disabled" -> AuthError.LoginDisabled
        "network" -> AuthError.Network
        else -> if (error.status == 429) AuthError.RateLimited else AuthError.Unknown
    }
    else -> AuthError.Unknown
}

/** POST /auth/google and /auth/apple: their 429 has nothing to do with codes. */
fun accountErrorOf(error: Throwable): AuthError =
    if ((error as? AuthApiException)?.status == 429) AuthError.GoogleRateLimited else authErrorOf(error)
