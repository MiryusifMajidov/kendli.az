package az.sifte.feature.post

import org.jetbrains.compose.resources.StringResource
import az.sifte.feature.post.res.*
import az.sifte.core.network.ApiException
import kotlinx.io.IOException

/** Everything that can go wrong while posting, each with one plain sentence for the seller. */
enum class PostError(val message: StringResource) {
    Network(Res.string.post_error_network),
    /** The app was closed while posting; the listing exists and some photos may still be missing. */
    Interrupted(Res.string.post_error_interrupted),
    SignedOut(Res.string.post_error_signed_out),
    Blocked(Res.string.post_error_blocked),
    Validation(Res.string.post_error_validation),
    PriceInvalid(Res.string.post_error_price_invalid),
    TypeInvalid(Res.string.post_error_type_invalid),
    OtherTextRequired(Res.string.post_error_other_text_required),
    TooManyPhotos(Res.string.post_error_too_many_photos),
    UploadRateLimited(Res.string.post_error_upload_rate_limited),
    FileTooLarge(Res.string.post_error_file_too_large),
    ImageUnreadable(Res.string.post_error_image_unreadable),
    RateLimited(Res.string.post_error_rate_limited),
    /** 30 listings in one day. */
    ListingLimit(Res.string.post_error_listing_limit),
    ListingGone(Res.string.post_error_listing_gone),
    Server(Res.string.post_error_server),
    Unknown(Res.string.post_error_unknown),
    // The plot outline drawn on the map (400 invalid_boundary); the wizard goes back to step 4 to fix it.
    BoundaryTooFew(Res.string.post_error_boundary_too_few),
    BoundaryTooMany(Res.string.post_error_boundary_too_many),
    BoundaryOutside(Res.string.post_error_boundary_outside),
    BoundaryZeroArea(Res.string.post_error_boundary_zero_area),
    BoundarySelfIntersecting(Res.string.post_error_boundary_self_intersecting),
    ;

    val isBoundary: Boolean
        get() = this == BoundaryTooFew || this == BoundaryTooMany || this == BoundaryOutside ||
            this == BoundaryZeroArea || this == BoundarySelfIntersecting
}

fun BoundaryProblem.toPostError(): PostError = when (this) {
    BoundaryProblem.TooFewPoints -> PostError.BoundaryTooFew
    BoundaryProblem.TooManyPoints -> PostError.BoundaryTooMany
    BoundaryProblem.OutsideAzerbaijan -> PostError.BoundaryOutside
    BoundaryProblem.ZeroArea -> PostError.BoundaryZeroArea
    BoundaryProblem.SelfIntersecting -> PostError.BoundarySelfIntersecting
}

/** The `reason` of 400 invalid_boundary (apps/api/src/listings/boundary.ts). */
internal fun boundaryErrorOf(reason: String): PostError = when (reason) {
    "too_few_points" -> PostError.BoundaryTooFew
    "too_many_points" -> PostError.BoundaryTooMany
    "outside_azerbaijan" -> PostError.BoundaryOutside
    "zero_area" -> PostError.BoundaryZeroArea
    // self_intersecting, and anything newer the app does not know yet: the lines most likely cross.
    else -> PostError.BoundarySelfIntersecting
}

/** Maps API error codes (apps/api/src/listings, media, auth guard) and network failures to [PostError]. */
fun postErrorOf(error: Throwable): PostError = when (error) {
    is BoundaryRejected -> boundaryErrorOf(error.reason)
    is ApiException -> when (error.code) {
        "invalid_boundary" -> PostError.BoundarySelfIntersecting
        "auth_required", "token_invalid", "account_deleted" -> PostError.SignedOut
        "account_blocked" -> PostError.Blocked
        "validation_failed" -> PostError.Validation
        "price_invalid" -> PostError.PriceInvalid
        "type_invalid" -> PostError.TypeInvalid
        "other_text_required" -> PostError.OtherTextRequired
        "too_many_photos", "too_many_files" -> PostError.TooManyPhotos
        "upload_rate_limited" -> PostError.UploadRateLimited
        "listing_rate_limited" -> PostError.ListingLimit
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
