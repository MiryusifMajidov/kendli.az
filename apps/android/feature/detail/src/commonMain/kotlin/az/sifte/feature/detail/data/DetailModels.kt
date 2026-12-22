package az.sifte.feature.detail.data

import az.sifte.core.model.Category
import kotlinx.serialization.Serializable

/** GET /listings/:id/full — everything the listing page needs. */
@Serializable
data class FullListing(
    val listing: ListingInfo,
    val isOwner: Boolean = false,
    val details: ListingDetails? = null,
    val photos: List<Photo> = emptyList(),
    val type: ListingType? = null,
    val otherText: String? = null,
    val seller: SellerInfo,
    val location: GeoPoint? = null,
)

@Serializable
data class ListingInfo(
    val id: String,
    val category: Category,
    val typeId: Int? = null,
    val dealType: String = "sale",
    val title: String,
    val description: String = "",
    val lang: String = "az",
    val priceTotalQ: Long? = null,
    val priceUnitQ: Long? = null,
    val unit: String? = null,
    /** numeric(14,3) as a string, e.g. "12.000". */
    val quantity: String? = null,
    val districtId: Int? = null,
    val village: String? = null,
    /** pending | active | rejected | sold | archived */
    val status: String = "active",
    val viewsCount: Int = 0,
    val isVip: Boolean = false,
    val createdAt: String? = null,
)

/** Category details: one flat object, the API only fills the fields of the listing's category. */
@Serializable
data class ListingDetails(
    // land
    val propertyType: String? = null,
    val landCategory: String? = null,
    val hasWater: Boolean? = null,
    val hasDocument: Boolean? = null,
    val nearRoad: Boolean? = null,
    val hasPower: Boolean? = null,
    /** The plot drawn on the map: [lng, lat] corners, open ring (the first corner is not repeated). */
    val boundary: List<List<Double>>? = null,
    /** Area of [boundary] in sot (100 m²), rounded to 0.1. */
    val boundaryAreaSot: Double? = null,
    // machinery
    val brand: String? = null,
    val model: String? = null,
    val year: Int? = null,
    val condition: String? = null,
    val engineHours: Int? = null,
    val withDriver: Boolean? = null,
    // market
    val kind: String? = null,
    val productName: String? = null,
    val wholesale: Boolean? = null,
    val minOrder: String? = null,
    val delivery: Boolean? = null,
    val breed: String? = null,
    val ageMonths: Int? = null,
    val sex: String? = null,
    val weightKg: Int? = null,
    val vaccinated: Boolean? = null,
    // service
    val priceBasis: String? = null,
    val ownEquipment: Boolean? = null,
)

/** [urls] keyed by width: "1600", "960", "400". */
@Serializable
data class Photo(val id: String, val width: Int? = null, val height: Int? = null, val urls: Map<String, String> = emptyMap()) {
    val large: String? get() = urls["1600"] ?: urls["960"] ?: urls["400"]
    val medium: String? get() = urls["960"] ?: urls["1600"] ?: urls["400"]
}

@Serializable
data class ListingType(val nameAz: String? = null, val nameRu: String? = null, val isOther: Boolean? = null)

@Serializable
data class SellerInfo(
    val id: String,
    val name: String? = null,
    val avatarUrl: String? = null,
    val verifiedLevel: Int = 0,
    val memberSince: String? = null,
    /** Whether calling is possible; the number itself comes from POST /listings/:id/contact. Older servers do not say. */
    val hasPhone: Boolean = true,
)

@Serializable
data class GeoPoint(val lat: Double, val lng: Double)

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
data class Comment(
    val id: String,
    val body: String,
    val lang: String? = null,
    val parentId: String? = null,
    val createdAt: String? = null,
    val author: CommentAuthor = CommentAuthor(),
)

@Serializable
data class CommentPage(val items: List<Comment> = emptyList(), val nextCursor: String? = null)

/** POST /listings/:id/contact */
@Serializable
data class ContactInfo(val phone: String, val whatsappUrl: String)

/** POST /translate */
@Serializable
data class Translation(val title: String? = null, val text: String, val target: String = "az", val sameLanguage: Boolean? = null)

/** GET /users/:id */
@Serializable
data class PublicProfile(
    val id: String,
    val name: String? = null,
    val avatarUrl: String? = null,
    val verifiedLevel: Int = 0,
    val memberSince: String? = null,
    val activeListings: Int = 0,
)

/** GET /me — only the fields this feature needs. */
@Serializable
data class MeLite(val id: String, val name: String? = null)

@Serializable
data class District(val id: Int, val name: String)

@Serializable
data class ConversationRef(val id: String)

@Serializable
data class ReportResult(val id: String? = null, val hidden: Boolean = false)

// Request bodies
@Serializable internal data class ContactBody(val channel: String)
@Serializable internal data class EventBody(val type: String)
@Serializable internal data class CommentBody(val body: String)
@Serializable internal data class TranslateBody(val kind: String, val id: String, val target: String)
@Serializable internal data class ConversationBody(val listingId: String)
@Serializable internal data class ReportBody(val targetType: String, val targetId: String, val reason: String, val note: String? = null)
