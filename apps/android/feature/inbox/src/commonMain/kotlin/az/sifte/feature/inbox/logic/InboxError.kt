package az.sifte.feature.inbox.logic

import az.sifte.core.network.ApiException
import kotlinx.io.IOException
import kotlinx.coroutines.CancellationException

/** Every failure the inbox shows. The UI maps each one to a plain AZ/RU sentence. */
enum class InboxError {
    Network,
    ConversationNotFound,
    /** Either side blocked the other. */
    Blocked,
    /** The other account was deleted or banned. */
    UserUnavailable,
    /** The signed-in account is banned. */
    AccountBlocked,
    /** Too many messages in a minute. */
    TooFast,
    /** Too many phone reveals in an hour. */
    ContactLimit,
    /** A sample (demo) listing: the seller has no phone. */
    DemoListing,
    /** The seller signed up without a phone number. */
    NoPhone,
    ListingGone,
    VoiceTooLong,
    VoiceUnsupported,
    UploadLimit,
    SignedOut,
    Generic,
}

/** API error codes (apps/api/src/chat, media, listings, auth) to [InboxError]. */
fun inboxErrorOf(code: String?, status: Int = 0): InboxError = when (code) {
    "conversation_not_found" -> InboxError.ConversationNotFound
    "blocked" -> InboxError.Blocked
    "user_unavailable", "user_not_found" -> InboxError.UserUnavailable
    "account_blocked", "account_deleted" -> InboxError.AccountBlocked
    "rate_limited" -> InboxError.TooFast
    "contact_rate_limited" -> InboxError.ContactLimit
    "demo_listing" -> InboxError.DemoListing
    "no_phone" -> InboxError.NoPhone
    "listing_not_found", "listing_unavailable" -> InboxError.ListingGone
    "file_too_large" -> InboxError.VoiceTooLong
    "unsupported_media_type", "invalid_media_key", "no_files" -> InboxError.VoiceUnsupported
    "upload_limit_exceeded", "upload_rate_limited" -> InboxError.UploadLimit
    "auth_required", "token_invalid" -> InboxError.SignedOut
    else -> when (status) {
        401 -> InboxError.SignedOut
        429 -> InboxError.TooFast
        else -> InboxError.Generic
    }
}

fun inboxErrorOf(t: Throwable): InboxError = when (t) {
    is CancellationException -> throw t
    is ApiException -> inboxErrorOf(t.code, t.status)
    is IOException -> InboxError.Network
    else -> if (t.cause is IOException) InboxError.Network else InboxError.Generic
}
