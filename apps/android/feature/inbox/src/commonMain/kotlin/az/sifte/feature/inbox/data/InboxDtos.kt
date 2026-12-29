package az.sifte.feature.inbox.data

import kotlinx.serialization.Serializable
import kotlinx.serialization.json.JsonElement

/* Shapes of apps/api/src/chat, notifications, media and listings responses used by the inbox. */

/** GET /me/inbox-counts */
@Serializable data class InboxCountsDto(val messages: Int = 0, val notifications: Int = 0)

@Serializable data class ConversationListingDto(
    val id: String,
    val title: String = "",
    val priceTotalQ: Long? = null,
    val photoUrl: String? = null,
)

/** [name] and [avatarUrl] are null for deleted accounts; [verifiedLevel] 2 means the ID was checked (see isVerified). */
@Serializable data class OtherPartyDto(
    val id: String,
    val name: String? = null,
    val avatarUrl: String? = null,
    val verifiedLevel: Int = 0,
    val deleted: Boolean = false,
    /** They are the seller and have a phone number. Older servers do not say. */
    val canCall: Boolean = true,
)

/** One row of GET /conversations. [lastMessage] is a server-built preview ("Səsli mesaj" for voice). */
@Serializable data class ConversationDto(
    val id: String,
    val listing: ConversationListingDto,
    val otherParty: OtherPartyDto,
    val lastMessage: String? = null,
    val unreadCount: Int = 0,
    val updatedAt: String? = null,
    /** I blocked the other person. */
    val blockedByMe: Boolean = false,
    /** I am the seller here. Older servers do not say. */
    val isSeller: Boolean? = null,
)

/** A chat message as the API and the socket `message` event send it. [type]: text | voice | image. */
@Serializable data class MessageDto(
    val id: String,
    val conversationId: String,
    val senderId: String,
    val type: String,
    val body: String? = null,
    val mediaKey: String? = null,
    val mediaUrl: String? = null,
    val durationS: Int? = null,
    val createdAt: String,
    val readAt: String? = null,
)

/** GET /conversations/:id/messages: newest first, 30 per page. */
@Serializable data class MessagePageDto(val items: List<MessageDto> = emptyList(), val nextCursor: String? = null)

@Serializable data class MarkReadDto(val conversationId: String? = null, val readAt: String? = null, val updated: Int = 0)

@Serializable data class TextMessageBody(val type: String, val body: String)
@Serializable data class VoiceMessageBody(val type: String, val mediaKey: String, val durationS: Int)

/** POST /media/voice */
@Serializable data class VoiceUploadDto(val key: String, val url: String? = null)

/** GET /me/notifications item. [data] carries ids such as listingId / conversationId. */
@Serializable data class NotificationDto(
    val id: String,
    val type: String,
    val title: String = "",
    val body: String = "",
    val data: Map<String, JsonElement>? = null,
    val readAt: String? = null,
    val createdAt: String,
)

@Serializable data class NotificationPageDto(
    val items: List<NotificationDto> = emptyList(),
    val nextCursor: String? = null,
    val unreadCount: Int = 0,
)

/** GET /me (only the id is needed here, to tell my messages from theirs). */
@Serializable data class MeDto(val id: String)

/** GET /listings/:id → { listing: { userId } }; used to know who the seller is. */
@Serializable data class ListingOwnerDto(val listing: Owner) {
    @Serializable data class Owner(
        val userId: String,
        val priceTotalQ: Long? = null,
        val priceUnitQ: Long? = null,
        val unit: String? = null,
        val quantity: String? = null,
    )
}

@Serializable data class ContactBody(val channel: String)

/** POST /listings/:id/contact */
@Serializable data class ContactDto(val phone: String, val whatsappUrl: String? = null)
