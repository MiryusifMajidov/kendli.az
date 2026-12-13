package az.kendli.feature.post

import androidx.annotation.StringRes
import az.kendli.core.network.ApiException
import java.io.IOException

/** Everything that can go wrong while posting, each with one plain sentence for the seller. */
enum class PostError(@StringRes val message: Int) {
    Network(R.string.post_error_network),
    /** The app was closed while posting; the listing exists and some photos may still be missing. */
    Interrupted(R.string.post_error_interrupted),
    SignedOut(R.string.post_error_signed_out),
    Blocked(R.string.post_error_blocked),
    Validation(R.string.post_error_validation),
    PriceInvalid(R.string.post_error_price_invalid),
    TypeInvalid(R.string.post_error_type_invalid),
    OtherTextRequired(R.string.post_error_other_text_required),
    TooManyPhotos(R.string.post_error_too_many_photos),
    UploadRateLimited(R.string.post_error_upload_rate_limited),
    FileTooLarge(R.string.post_error_file_too_large),
    ImageUnreadable(R.string.post_error_image_unreadable),
    RateLimited(R.string.post_error_rate_limited),
    ListingGone(R.string.post_error_listing_gone),
    Server(R.string.post_error_server),
    Unknown(R.string.post_error_unknown),
}

/** Maps API error codes (apps/api/src/listings, media, auth guard) and network failures to [PostError]. */
fun postErrorOf(error: Throwable): PostError = when (error) {
    is ApiException -> when (error.code) {
        "auth_required", "token_invalid", "account_deleted" -> PostError.SignedOut
        "account_blocked" -> PostError.Blocked
        "validation_failed" -> PostError.Validation
        "price_invalid" -> PostError.PriceInvalid
        "type_invalid" -> PostError.TypeInvalid
        "other_text_required" -> PostError.OtherTextRequired
        "too_many_photos", "too_many_files" -> PostError.TooManyPhotos
        "upload_rate_limited" -> PostError.UploadRateLimited
        "file_too_large", "upload_limit_exceeded" -> PostError.FileTooLarge
        "image_unreadable", "unsupported_media_type", "no_files", "unexpected_file_field" -> PostError.ImageUnreadable
        "listing_not_found", "not_listing_owner" -> PostError.ListingGone
        else -> when {
            error.status == 401 -> PostError.SignedOut
            error.status == 429 -> PostError.RateLimited
            error.status >= 500 -> PostError.Server
            else -> PostError.Unknown
        }
    }
    is IOException -> PostError.Network
    else -> if (error.cause is IOException) PostError.Network else PostError.Unknown
}
