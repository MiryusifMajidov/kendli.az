package az.sifte.feature.feed

import az.sifte.core.model.ListingCard
import az.sifte.feature.feed.data.Engagement
import az.sifte.feature.feed.data.FeedComment
import az.sifte.feature.feed.data.FeedFull
import az.sifte.feature.feed.data.Reaction

/** The search API refuses page numbers above 50. */
const val MAX_SEARCH_PAGE = 50

/** Start loading the next page when the user is this many listings from the end. */
const val PREFETCH_DISTANCE = 3

const val COMMENT_MAX_LENGTH = 500

/** Search cards carry the 400 px photo (".../400.webp"); full-screen wants the 960 px one. */
fun largerPhoto(url: String?): String? = url?.replace(Regex("/400\\.webp(\\?.*)?$")) { m -> "/960.webp" + m.groupValues[1] }

/** True when the next page should be requested while the user is at [index]. */
fun shouldPrefetch(index: Int, size: Int, hasMore: Boolean, loadingMore: Boolean): Boolean =
    hasMore && !loadingMore && size > 0 && index >= size - PREFETCH_DISTANCE

/** Appends a page, skipping listings already shown (VIP listings can move between pages). */
fun appendUnique(current: List<ListingCard>, next: List<ListingCard>): List<ListingCard> {
    val seen = current.mapTo(HashSet()) { it.id }
    return current + next.filter { seen.add(it.id) }
}

/** Counters and the viewer's own like / save, as shown on the right rail. */
data class Reactions(
    val likes: Int = 0,
    val saves: Int = 0,
    val comments: Int = 0,
    val liked: Boolean = false,
    val saved: Boolean = false,
) {
    fun isOn(reaction: Reaction): Boolean = when (reaction) {
        Reaction.Like -> liked
        Reaction.Save -> saved
    }

    /** Optimistic toggle: flips the flag and moves the counter with it (never below zero). */
    fun toggle(reaction: Reaction): Reactions = when (reaction) {
        Reaction.Like -> copy(liked = !liked, likes = (likes + if (liked) -1 else 1).coerceAtLeast(0))
        Reaction.Save -> copy(saved = !saved, saves = (saves + if (saved) -1 else 1).coerceAtLeast(0))
    }

    fun withComments(delta: Int): Reactions = copy(comments = (comments + delta).coerceAtLeast(0))
}

fun Engagement.toReactions(): Reactions =
    Reactions(likes = likes, saves = saves, comments = comments, liked = likedByMe, saved = savedByMe)

/** What /listings/:id/full adds to a search card in the feed. */
data class FeedDetails(
    val title: String,
    val description: String,
    val lang: String,
    val photos: List<String>,
    val sellerId: String,
    val sellerName: String?,
    val sellerAvatar: String?,
    val sellerVerified: Boolean,
    val isOwner: Boolean,
    val hasPhone: Boolean = true,
)

/** The green button on the rail. */
enum class RailContact { Call, Chat }

/**
 * Call where the seller has a number, else chat, which reaches everyone; so chat is also the guess until
 * [details] arrive. null on one's own listing without a number: there is nobody to write to.
 */
fun railContact(details: FeedDetails?): RailContact? = when {
    details == null -> RailContact.Chat
    details.hasPhone -> RailContact.Call
    details.isOwner -> null
    else -> RailContact.Chat
}

fun FeedFull.toDetails(): FeedDetails = FeedDetails(
    title = listing.title,
    description = listing.description.trim(),
    lang = listing.lang,
    photos = photos.mapNotNull { it.urls["960"] ?: it.urls["1600"] ?: it.urls["400"] },
    sellerId = seller.id,
    sellerName = seller.name?.takeIf { it.isNotBlank() },
    sellerAvatar = seller.avatarUrl,
    sellerVerified = isVerified(seller.verifiedLevel),
    isOwner = isOwner,
    hasPhone = seller.hasPhone,
)

/** Level 2 means the seller's identity was checked by a moderator (the blue mark). */
fun isVerified(level: Int): Boolean = level >= 2

const val SHARE_BASE = "https://sifte.az/elan/"

fun shareText(title: String, id: String): String = "$title\n$SHARE_BASE$id"

/** Mirrors the API rule: 1–500 characters after trimming, no control characters. */
fun commentInputValid(text: String): Boolean {
    val body = text.trim()
    if (body.isEmpty() || body.length > COMMENT_MAX_LENGTH) return false
    return body.none { c -> c.code in 0x00..0x08 || c.code == 0x0B || c.code == 0x0C || c.code in 0x0E..0x1F || c.code == 0x7F }
}

/** The listing owner removes any comment on their listing; everyone else only their own. */
fun canDeleteComment(comment: FeedComment, myId: String?, isListingOwner: Boolean): Boolean =
    isListingOwner || (myId != null && comment.author.id == myId)

/** Anyone may report someone else's comment; there is nothing to report on your own. */
fun canReportComment(comment: FeedComment, myId: String?): Boolean =
    !comment.author.deleted && (myId == null || comment.author.id != myId)

/** Rail counters: exact up to 9 999, then "12K", "3M". */
fun compactCount(n: Int): String = when {
    n < 10_000 -> n.coerceAtLeast(0).toString()
    n < 1_000_000 -> "${n / 1_000}K"
    else -> "${n / 1_000_000}M"
}

/** "2026-12-14T09:30:00.000Z" → "14.12.2026"; null for anything unexpected. */
fun shortDate(iso: String?): String? {
    val m = iso?.let { Regex("^(\\d{4})-(\\d{2})-(\\d{2})").find(it) } ?: return null
    val (y, mo, d) = m.destructured
    return "$d.$mo.$y"
}

/** The translation target follows the app language: Russian for "ru", Azerbaijani otherwise. */
fun translationTarget(appLanguage: String): String = if (appLanguage.lowercase().startsWith("ru")) "ru" else "az"
