package az.sifte.feature.profile

import org.jetbrains.compose.resources.StringResource
import az.sifte.feature.profile.res.*
import az.sifte.core.network.ApiException
import kotlinx.io.IOException

/** What went wrong, in terms a screen can explain in plain words. */
enum class ProfileError {
    Network,
    NotFound,
    NotOwner,
    Archived,
    SoldTextFrozen,
    NotActive,
    PriceInvalid,
    TitleInvalid,
    NameNotAllowed,
    Blocked,
    RateLimited,
    ImageType,
    ImageTooLarge,
    VerificationPending,
    AlreadyVerified,
    AccountTooNew,
    HasReports,
    PaymentUnavailable,
    PaymentFailed,
    SessionGone,
    Unknown,
}

/** Maps an API or network failure to a [ProfileError]. */
fun profileErrorOf(error: Throwable): ProfileError = when (error) {
    is ApiException -> profileErrorOfCode(error.status, error.code)
    is IOException -> ProfileError.Network
    else -> ProfileError.Unknown
}

fun profileErrorOfCode(status: Int, code: String): ProfileError = when (code) {
    "listing_not_found", "payment_not_found" -> ProfileError.NotFound
    "forbidden", "not_listing_owner", "not_payment_owner" -> ProfileError.NotOwner
    "listing_archived" -> ProfileError.Archived
    "listing_sold" -> ProfileError.SoldTextFrozen
    "listing_not_active" -> ProfileError.NotActive
    "invalid_price", "price_invalid" -> ProfileError.PriceInvalid
    "name_not_allowed" -> ProfileError.NameNotAllowed
    "user_blocked", "account_blocked" -> ProfileError.Blocked
    "upload_rate_limited" -> ProfileError.RateLimited
    "unsupported_media_type", "no_files", "verification_files_required", "unexpected_file_field", "invalid_verification_key" -> ProfileError.ImageType
    "file_too_large", "upload_limit_exceeded", "too_many_files" -> ProfileError.ImageTooLarge
    "verification_pending" -> ProfileError.VerificationPending
    "already_verified" -> ProfileError.AlreadyVerified
    "account_too_new" -> ProfileError.AccountTooNew
    "has_upheld_reports" -> ProfileError.HasReports
    "payment_provider_not_configured", "promotions_disabled", "test_provider_disabled", "iap_not_configured" -> ProfileError.PaymentUnavailable
    "payment_state_conflict", "promotion_state_conflict" -> ProfileError.PaymentFailed
    "auth_required", "token_invalid" -> ProfileError.SessionGone
    "user_not_found" -> ProfileError.SessionGone
    else -> when {
        status == 429 -> ProfileError.RateLimited
        status == 413 -> ProfileError.ImageTooLarge
        status == 400 || status == 422 -> if (code == "validation_failed" || code == "invalid_body") ProfileError.TitleInvalid else ProfileError.Unknown
        status == 401 -> ProfileError.SessionGone
        status == 404 -> ProfileError.NotFound
        else -> ProfileError.Unknown
    }
}

fun ProfileError.messageRes(): StringResource = when (this) {
    ProfileError.Network -> Res.string.profile_err_network
    ProfileError.NotFound -> Res.string.profile_err_not_found
    ProfileError.NotOwner -> Res.string.profile_err_not_owner
    ProfileError.Archived -> Res.string.profile_err_archived
    ProfileError.SoldTextFrozen -> Res.string.profile_err_sold_text
    ProfileError.NotActive -> Res.string.profile_err_not_active
    ProfileError.PriceInvalid -> Res.string.profile_err_price
    ProfileError.TitleInvalid -> Res.string.profile_err_title
    ProfileError.NameNotAllowed -> Res.string.profile_err_name
    ProfileError.Blocked -> Res.string.profile_err_blocked
    ProfileError.RateLimited -> Res.string.profile_err_rate
    ProfileError.ImageType -> Res.string.profile_err_image_type
    ProfileError.ImageTooLarge -> Res.string.profile_err_image_large
    ProfileError.VerificationPending -> Res.string.profile_err_verify_pending
    ProfileError.AlreadyVerified -> Res.string.profile_err_verify_done
    ProfileError.AccountTooNew -> Res.string.profile_err_verify_new
    ProfileError.HasReports -> Res.string.profile_err_verify_reports
    ProfileError.PaymentUnavailable -> Res.string.profile_err_payment
    ProfileError.PaymentFailed -> Res.string.profile_err_payment_failed
    ProfileError.SessionGone -> Res.string.profile_err_session
    ProfileError.Unknown -> Res.string.profile_err_unknown
}
