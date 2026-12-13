package az.kendli.feature.inbox.logic

/** Where tapping a notification leads. Kept free of navigation types so it can be unit-tested. */
sealed interface NotificationTarget {
    data class Listing(val listingId: String) : NotificationTarget
    data class EditListing(val listingId: String) : NotificationTarget
    data class Chat(val conversationId: String) : NotificationTarget
    data object Profile : NotificationTarget
    data object Verify : NotificationTarget
    data object SavedSearches : NotificationTarget
}

/** Notification types from apps/api/src/notifications/templates.ts and the ids each one carries in `data`. */
fun notificationTarget(type: String, data: Map<String, String>): NotificationTarget? {
    val listingId = data["listingId"]?.takeIf { it.isNotBlank() }
    return when (type) {
        "listing_approved", "listing_moved", "comment", "price_dropped" -> listingId?.let { NotificationTarget.Listing(it) }
        // A rejected listing is not public; the owner fixes it in the editor.
        "listing_rejected" -> listingId?.let { NotificationTarget.EditListing(it) }
        "message" -> data["conversationId"]?.takeIf { it.isNotBlank() }?.let { NotificationTarget.Chat(it) }
        "promotion_expiring", "payment_succeeded" -> NotificationTarget.Profile
        "verification" -> NotificationTarget.Verify
        "saved_search" -> NotificationTarget.SavedSearches
        else -> listingId?.let { NotificationTarget.Listing(it) }
    }
}

/** What kind of icon an inbox notification row shows. */
enum class NotificationKind { Listing, Comment, Message, Price, Promotion, Payment, Verification, Search, Other }

fun notificationKind(type: String): NotificationKind = when (type) {
    "listing_approved", "listing_rejected", "listing_moved" -> NotificationKind.Listing
    "comment" -> NotificationKind.Comment
    "message" -> NotificationKind.Message
    "price_dropped" -> NotificationKind.Price
    "promotion_expiring" -> NotificationKind.Promotion
    "payment_succeeded" -> NotificationKind.Payment
    "verification" -> NotificationKind.Verification
    "saved_search" -> NotificationKind.Search
    else -> NotificationKind.Other
}
