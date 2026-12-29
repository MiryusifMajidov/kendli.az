package az.sifte.feature.profile

import az.sifte.core.model.Category
import az.sifte.core.model.ListingCard
import az.sifte.core.model.Page
import az.sifte.core.network.SifteHttp
import az.sifte.core.network.apiCall
import io.ktor.client.call.body
import io.ktor.client.plugins.timeout
import io.ktor.client.request.HttpRequestBuilder
import io.ktor.client.request.delete
import io.ktor.client.request.forms.MultiPartFormDataContent
import io.ktor.client.request.forms.formData
import io.ktor.client.request.get
import io.ktor.client.request.parameter
import io.ktor.client.request.patch
import io.ktor.client.request.post
import io.ktor.client.request.put
import io.ktor.client.request.setBody
import io.ktor.http.ContentType
import io.ktor.http.Headers
import io.ktor.http.HttpHeaders
import io.ktor.http.contentType
import kotlinx.serialization.Serializable

// ---- Account (GET/PATCH/DELETE /me) ----

@Serializable data class MeCounts(val activeListings: Int = 0, val totalViews: Int = 0)

@Serializable
data class Me(
    val id: String,
    /** null for an account opened with Google. */
    val phone: String? = null,
    val phoneDisplay: String? = null,
    /** The address of the Google account; null for an account opened by phone. */
    val email: String? = null,
    val name: String? = null,
    val avatarUrl: String? = null,
    val lang: String = "az",
    val fontScale: Float = 1f,
    val verifiedLevel: Int = 0,
    val blocked: Boolean = false,
    val counts: MeCounts = MeCounts(),
)

@Serializable
data class UpdateMeBody(val name: String? = null, val lang: String? = null, val fontScale: Float? = null)

@Serializable data class AvatarResponse(val avatarUrl: String)

// ---- My listings (GET /me/listings, owner actions on /listings/:id) ----

@Serializable
data class MyListing(
    val id: String,
    val category: Category,
    val dealType: String = "sale",
    val title: String,
    val status: String,
    val priceTotalQ: Long? = null,
    val priceUnitQ: Long? = null,
    val unit: String? = null,
    val quantity: String? = null,
    val village: String? = null,
    val viewsCount: Int = 0,
    val vipUntil: String? = null,
    /** The moderator's note on a rejected listing (GET /me/listings sends it as rejectionReason). */
    val rejectionReason: String? = null,
    /** 400 px cover ("/media/..."); null when the listing has no photo, then the category placeholder is shown. */
    val photoUrl: String? = null,
) {
    fun toCard(): ListingCard = ListingCard(
        id = id, category = category, dealType = dealType, title = title,
        priceTotalQ = priceTotalQ, priceUnitQ = priceUnitQ, unit = unit, quantity = quantity,
        village = village, viewsCount = viewsCount, photoUrl = photoUrl,
    )
}

@Serializable
data class EditListingBody(
    val title: String? = null,
    val description: String? = null,
    val priceMode: String? = null,
    val amountQ: Long? = null,
    val quantity: Double? = null,
    val dealType: String? = null,
)

// ---- Listing stats (GET /listings/:id/stats) and engagement (GET /listings/:id/engagement) ----

@Serializable
data class StatCounts(
    val day: String = "",
    val views: Int = 0,
    val phoneClicks: Int = 0,
    val whatsappClicks: Int = 0,
    val messages: Int = 0,
    val saves: Int = 0,
    val shares: Int = 0,
) {
    val calls: Int get() = phoneClicks + whatsappClicks
}

@Serializable
data class ListingStats(
    val totals: StatCounts = StatCounts(),
    val today: StatCounts = StatCounts(),
    val daily: List<StatCounts> = emptyList(),
)

@Serializable data class EngagementSummary(val likes: Int = 0, val saves: Int = 0, val comments: Int = 0)

// ---- Full listing, for editing (GET /listings/:id/full; the owner sees non-active listings too) ----

@Serializable
data class FullListing(
    val id: String,
    val category: Category,
    val dealType: String = "sale",
    val title: String,
    val description: String = "",
    val status: String,
    val priceTotalQ: Long? = null,
    val priceUnitQ: Long? = null,
    val unit: String? = null,
    val quantity: String? = null,
    val isVip: Boolean = false,
)

@Serializable data class FullListingResponse(val listing: FullListing, val isOwner: Boolean = false)

// ---- Verification (GET/POST /me/verification, POST /media/verification) ----

@Serializable data class VerificationLatest(val id: String? = null, val status: String, val reason: String? = null)

@Serializable
data class Eligibility(val phoneVerified: Boolean = true, val accountAgeOk: Boolean = false, val noUpheldReports: Boolean = true)

@Serializable
data class VerificationStatus(
    val verifiedLevel: Int = 0,
    val latest: VerificationLatest? = null,
    val eligibility: Eligibility = Eligibility(),
)

@Serializable data class VerificationKeys(val frontKey: String, val selfieKey: String)

// ---- Promotions ----

@Serializable data class PromotionPrice(val type: String, val amountQ: Long, val days: Int = 0)

@Serializable private data class CreatePromotionBody(val type: String)

@Serializable data class PurchaseResponse(val paymentId: String, val amountQ: Long = 0, val checkoutUrl: String)

@Serializable data class PaymentRow(val id: String, val status: String)

// ---- Saves / likes (GET /me/saves, /me/likes) ----

@Serializable
data class ReactedListing(
    val id: String,
    val category: Category,
    val dealType: String = "sale",
    val title: String,
    val priceTotalQ: Long? = null,
    val priceUnitQ: Long? = null,
    val unit: String? = null,
    val quantity: String? = null,
    val districtId: Int? = null,
    val village: String? = null,
    val viewsCount: Int = 0,
    val isVip: Boolean = false,
    val photoUrl: String? = null,
    val coverUrl: String? = null,
) {
    fun toCard(): ListingCard = ListingCard(
        id = id, category = category, dealType = dealType, title = title,
        priceTotalQ = priceTotalQ, priceUnitQ = priceUnitQ, unit = unit, quantity = quantity,
        village = village, viewsCount = viewsCount, isVip = isVip, photoUrl = photoUrl ?: coverUrl, districtId = districtId,
    )
}

// ---- Notification preferences and logout ----

@Serializable private data class PrefBody(val type: String, val enabled: Boolean)

@Serializable private data class RefreshBody(val refreshToken: String)

/** Every endpoint the profile feature calls. Paths are relative to the API base (".../api/"). */
class ProfileApi(private val http: SifteHttp) {
    private val client get() = http.client

    suspend fun me(): Me = apiCall { client.get("me").body() }

    suspend fun updateMe(body: UpdateMeBody): Me = apiCall {
        client.patch("me") { contentType(ContentType.Application.Json); setBody(body) }.body()
    }

    suspend fun deleteMe() { apiCall { client.delete("me") } }

    suspend fun myListings(status: String?, cursor: String? = null, limit: Int = 20): Page<MyListing> = apiCall {
        client.get("me/listings") {
            status?.let { parameter("status", it) }
            cursor?.let { parameter("cursor", it) }
            parameter("limit", limit)
        }.body()
    }

    suspend fun markSold(id: String) { apiCall { client.post("listings/$id/sold") } }

    suspend fun archive(id: String) { apiCall { client.delete("listings/$id") } }

    suspend fun fullListing(id: String): FullListingResponse = apiCall { client.get("listings/$id/full").body() }

    suspend fun editListing(id: String, body: EditListingBody): MyListing = apiCall {
        client.patch("listings/$id") { contentType(ContentType.Application.Json); setBody(body) }.body()
    }

    suspend fun listingStats(id: String): ListingStats = apiCall { client.get("listings/$id/stats").body() }

    suspend fun engagement(id: String): EngagementSummary = apiCall { client.get("listings/$id/engagement").body() }

    suspend fun verification(): VerificationStatus = apiCall { client.get("me/verification").body() }

    suspend fun submitVerification(keys: VerificationKeys) {
        apiCall { client.post("me/verification") { contentType(ContentType.Application.Json); setBody(keys) } }
    }

    suspend fun uploadAvatar(jpeg: ByteArray): AvatarResponse = apiCall {
        client.post("media/avatar") {
            slowUpload()
            setBody(MultiPartFormDataContent(formData { append("avatar", jpeg, jpegHeaders("avatar.jpg")) }))
        }.body()
    }

    suspend fun uploadVerification(front: ByteArray, selfie: ByteArray): VerificationKeys = apiCall {
        client.post("media/verification") {
            slowUpload()
            setBody(
                MultiPartFormDataContent(
                    formData {
                        append("front", front, jpegHeaders("front.jpg"))
                        append("selfie", selfie, jpegHeaders("selfie.jpg"))
                    },
                ),
            )
        }.body()
    }

    suspend fun promotionPrices(): List<PromotionPrice> = apiCall { client.get("promotions/prices").body() }

    suspend fun purchase(listingId: String, type: String): PurchaseResponse = apiCall {
        client.post("listings/$listingId/promotions") { contentType(ContentType.Application.Json); setBody(CreatePromotionBody(type)) }.body()
    }

    suspend fun confirmTestPayment(paymentId: String) { apiCall { client.post("payments/test/$paymentId/confirm") } }

    suspend fun payments(limit: Int = 30): List<PaymentRow> = apiCall {
        client.get("me/payments") { parameter("limit", limit) }.body()
    }

    /** [kind]: saves | likes */
    suspend fun reacted(kind: String, cursor: String? = null, limit: Int = 20): Page<ReactedListing> = apiCall {
        client.get("me/${pathOf(kind)}") {
            cursor?.let { parameter("cursor", it) }
            parameter("limit", limit)
        }.body()
    }

    /** Unsave or unlike. */
    suspend fun removeReaction(kind: String, listingId: String) {
        apiCall { client.delete("listings/$listingId/${if (kind == SavedKind.LIKES) "like" else "save"}") }
    }

    suspend fun notificationPrefs(): Map<String, Boolean> = apiCall { client.get("me/notification-prefs").body() }

    suspend fun setNotificationPref(type: String, enabled: Boolean): Map<String, Boolean> = apiCall {
        client.put("me/notification-prefs") { contentType(ContentType.Application.Json); setBody(PrefBody(type, enabled)) }.body()
    }

    suspend fun logout(refreshToken: String) {
        apiCall { client.post("auth/logout") { contentType(ContentType.Application.Json); setBody(RefreshBody(refreshToken)) } }
    }

    /** Ends the account's sessions on every phone and computer, this one included. */
    suspend fun logoutAll() {
        apiCall { client.post("auth/logout-all") }
    }

    /** Rural 3G: photos can take far longer than the client's default 20 s. */
    private fun HttpRequestBuilder.slowUpload() = timeout { requestTimeoutMillis = 120_000; socketTimeoutMillis = 60_000 }

    private fun pathOf(kind: String) = if (kind == SavedKind.LIKES) "likes" else "saves"

    private fun jpegHeaders(fileName: String) = Headers.build {
        append(HttpHeaders.ContentType, "image/jpeg")
        append(HttpHeaders.ContentDisposition, "filename=\"$fileName\"")
    }
}

object SavedKind {
    const val SAVES = "saves"
    const val LIKES = "likes"
}
