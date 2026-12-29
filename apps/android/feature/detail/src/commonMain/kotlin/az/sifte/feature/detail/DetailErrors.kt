package az.sifte.feature.detail

import az.sifte.core.network.ApiException
import kotlinx.io.IOException

/** Everything that can go wrong on the listing, seller and report screens, in terms the user understands. */
enum class DetailError {
    ListingNotFound,
    UserNotFound,
    CommentGone,
    SignInNeeded,
    RateLimited,
    ContactRateLimited,
    ReportRateLimited,
    /** Too many new chats; writing in the existing ones still works. */
    ConversationRateLimited,
    /** A sample listing: the seller has no phone. */
    DemoListing,
    /** The seller signed up without a phone number: only chat reaches them. */
    NoPhone,
    TranslationUnavailable,
    AlreadyReported,
    CannotReportSelf,
    ListingNotActive,
    ListingUnavailable,
    AccountBlocked,
    SellerUnavailable,
    ChatBlocked,
    OwnListing,
    Forbidden,
    Invalid,
    Network,
    Unknown,
}

/** Maps an API or network failure to a [DetailError]. */
fun detailErrorOf(error: Throwable): DetailError = when (error) {
    is ApiException -> when (error.code) {
        "listing_not_found", "target_not_found" -> DetailError.ListingNotFound
        "user_not_found" -> DetailError.UserNotFound
        "comment_not_found" -> DetailError.CommentGone
        "auth_required", "token_invalid" -> DetailError.SignInNeeded
        "rate_limited" -> DetailError.RateLimited
        "contact_rate_limited" -> DetailError.ContactRateLimited
        "report_rate_limited" -> DetailError.ReportRateLimited
        "conversation_rate_limited" -> DetailError.ConversationRateLimited
        "demo_listing" -> DetailError.DemoListing
        "no_phone" -> DetailError.NoPhone
        "translation_unavailable" -> DetailError.TranslationUnavailable
        "already_reported" -> DetailError.AlreadyReported
        "cannot_report_self" -> DetailError.CannotReportSelf
        "listing_not_active" -> DetailError.ListingNotActive
        "listing_unavailable" -> DetailError.ListingUnavailable
        "user_blocked", "account_blocked", "account_deleted" -> DetailError.AccountBlocked
        "user_unavailable" -> DetailError.SellerUnavailable
        "blocked" -> DetailError.ChatBlocked
        "own_listing" -> DetailError.OwnListing
        "forbidden" -> DetailError.Forbidden
        "validation_failed", "parent_invalid" -> DetailError.Invalid
        else -> when (error.status) {
            401 -> DetailError.SignInNeeded
            403 -> DetailError.Forbidden
            404 -> DetailError.ListingNotFound
            409 -> if (error.code == "unknown") DetailError.Unknown else DetailError.ListingNotActive
            429 -> DetailError.RateLimited
            503 -> DetailError.TranslationUnavailable
            else -> DetailError.Unknown
        }
    }
    is IOException -> DetailError.Network
    else -> if (error.isNetworkLike()) DetailError.Network else DetailError.Unknown
}

/** Ktor timeouts and unresolved hosts do not always extend IOException; recognise them by class name. */
private fun Throwable.isNetworkLike(): Boolean {
    var t: Throwable? = this
    repeat(4) {
        val name = t?.let { it::class.simpleName }.orEmpty()
        if (t is IOException || name.contains("Timeout") || name.contains("UnresolvedAddress") || name.contains("Connect")) return true
        t = t?.cause ?: return false
    }
    return false
}
