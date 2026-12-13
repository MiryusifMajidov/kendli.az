package az.kendli.feature.auth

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
        "network" -> AuthError.Network
        else -> if (error.status == 429) AuthError.RateLimited else AuthError.Unknown
    }
    else -> AuthError.Unknown
}
