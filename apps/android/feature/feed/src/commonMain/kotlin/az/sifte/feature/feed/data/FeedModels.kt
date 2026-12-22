package az.sifte.feature.feed.data

import kotlinx.serialization.Serializable

/** GET /listings/:id/full — only the parts the feed shows on top of the search card. */
@Serializable
data class FeedFull(
    val listing: FeedListingInfo,
    val isOwner: Boolean = false,
    val photos: List<FeedPhoto> = emptyList(),
    val seller: FeedSeller,
)

@Serializable
data class FeedListingInfo(
    val id: String,
    val title: String,
    val description: String = "",
    val lang: String = "az",
)

/** [urls] keyed by width: "1600", "960", "400". */
@Serializable
data class FeedPhoto(val id: String, val urls: Map<String, String> = emptyMap())

@Serializable
data class FeedSeller(
    val id: String,
    val name: String? = null,
    val avatarUrl: String? = null,
    val verifiedLevel: Int = 0,
    /** Whether the seller can be called. Older servers do not say. */
    val hasPhone: Boolean = true,
)

/** GET /listings/:id/engagement */
@Serializable
data class Engagement(
    val likes: Int = 0,
    val saves: Int = 0,
    val comments: Int = 0,
    val viewsCount: Int = 0,
    val likedByMe: Boolean = false,
    val savedByMe: Boolean = false,
)

/** A comment author; a deleted account has no id and no name. */
@Serializable
data class CommentAuthor(
    val id: String? = null,
    val name: String? = null,
    val avatarUrl: String? = null,
    val verifiedLevel: Int = 0,
    val isSeller: Boolean = false,
    val deleted: Boolean = false,
)

@Serializable
data class FeedComment(
    val id: String,
    val body: String,
    val lang: String? = null,
    val parentId: String? = null,
    val createdAt: String? = null,
    val author: CommentAuthor = CommentAuthor(),
)

/** GET /listings/:id/comments */
@Serializable
data class CommentPage(val items: List<FeedComment> = emptyList(), val nextCursor: String? = null)

/** POST /listings/:id/comments returns the row without the author. */
@Serializable
data class CreatedComment(
    val id: String,
    val body: String,
    val lang: String? = null,
    val parentId: String? = null,
    val createdAt: String? = null,
)

/** POST /listings/:id/contact */
@Serializable
data class ContactInfo(val phone: String, val whatsappUrl: String? = null)

/** POST /conversations: the new or existing chat about a listing. */
@Serializable
data class ConversationRef(val id: String)

/** POST /translate */
@Serializable
data class Translated(
    val title: String? = null,
    val text: String = "",
    val target: String = "az",
    val cached: Boolean = false,
    val sameLanguage: Boolean = false,
)

/** GET /me — only who the viewer is, to know which comments they may delete. */
@Serializable
data class FeedMe(
    val id: String,
    val name: String? = null,
    val avatarUrl: String? = null,
    val verifiedLevel: Int = 0,
)

@Serializable internal data class EventBody(val type: String)
@Serializable internal data class ContactBody(val channel: String)
@Serializable internal data class ConversationBody(val listingId: String)
@Serializable internal data class CommentBody(val body: String)
@Serializable internal data class TranslateBody(val kind: String, val id: String, val target: String)
