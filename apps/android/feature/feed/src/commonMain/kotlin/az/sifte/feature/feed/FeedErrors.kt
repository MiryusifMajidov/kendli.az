package az.sifte.feature.feed

import az.sifte.core.network.ApiException
import kotlinx.io.IOException
import kotlin.coroutines.cancellation.CancellationException

/** Everything the feed may tell the user in a short message. */
enum class FeedMessage {
    Network,
    NotFound,
    RateLimited,
    ContactRateLimited,
    /** Too many new chats; writing in the existing ones still works. */
    ConversationRateLimited,
    /** A sample listing: the seller has no phone. */
    DemoListing,
    /** The seller signed up without a phone number: only chat reaches them. */
    NoPhone,
    TranslationUnavailable,
    SameLanguage,
    Blocked,
    NotActive,
    CommentGone,
    Forbidden,
    Invalid,
    NoDialer,
    SignIn,
    Unknown,
}

/** Maps an API or network failure to a plain-words message. */
fun messageOf(error: Throwable): FeedMessage = when (error) {
    is ApiException -> when (error.code) {
        "listing_not_found", "listing_unavailable" -> FeedMessage.NotFound
        "contact_rate_limited" -> FeedMessage.ContactRateLimited
        "conversation_rate_limited" -> FeedMessage.ConversationRateLimited
        "demo_listing" -> FeedMessage.DemoListing
        "no_phone" -> FeedMessage.NoPhone
        "rate_limited" -> FeedMessage.RateLimited
        "translation_unavailable" -> FeedMessage.TranslationUnavailable
        "user_blocked", "account_blocked" -> FeedMessage.Blocked
        "listing_not_active" -> FeedMessage.NotActive
        "comment_not_found" -> FeedMessage.CommentGone
        "forbidden" -> FeedMessage.Forbidden
        "validation_failed", "parent_invalid" -> FeedMessage.Invalid
        else -> when (error.status) {
            401 -> FeedMessage.SignIn
            403 -> FeedMessage.Forbidden
            404 -> FeedMessage.NotFound
            429 -> FeedMessage.RateLimited
            else -> FeedMessage.Unknown
        }
    }
    is IOException -> FeedMessage.Network
    else -> FeedMessage.Unknown
}

/** POST /translate: any 503 means no translator is set up yet. */
fun translateMessageOf(error: Throwable): FeedMessage =
    if (error is ApiException && error.status == 503) FeedMessage.TranslationUnavailable else messageOf(error)

/** runCatching that lets coroutine cancellation through. */
suspend fun <T> attempt(block: suspend () -> T): Result<T> = try {
    Result.success(block())
} catch (e: CancellationException) {
    throw e
} catch (e: Exception) {
    Result.failure(e)
}
