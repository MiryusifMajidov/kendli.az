package az.kendli.feature.detail.data

import az.kendli.core.model.Category
import az.kendli.core.model.ListingCard
import az.kendli.core.model.Page
import az.kendli.core.network.KendliApi
import az.kendli.core.network.KendliHttp
import az.kendli.core.network.apiCall
import io.ktor.client.call.body
import io.ktor.client.request.delete
import io.ktor.client.request.get
import io.ktor.client.request.parameter
import io.ktor.client.request.post
import io.ktor.client.request.put
import io.ktor.client.request.setBody
import io.ktor.http.ContentType
import io.ktor.http.contentType

/** Endpoints used by the listing page, the seller page and the report form. All calls are suspend (Ktor/OkHttp, off the main thread). */
class DetailApi(private val http: KendliHttp, private val search: KendliApi) {

    suspend fun full(id: String): FullListing = apiCall { http.client.get("listings/$id/full").body() }

    suspend fun engagement(id: String): Engagement = apiCall { http.client.get("listings/$id/engagement").body() }

    suspend fun setLiked(id: String, on: Boolean) {
        apiCall { if (on) http.client.put("listings/$id/like") else http.client.delete("listings/$id/like") }
    }

    suspend fun setSaved(id: String, on: Boolean) {
        apiCall { if (on) http.client.put("listings/$id/save") else http.client.delete("listings/$id/save") }
    }

    /** view | phone_click | whatsapp_click | message_start | share */
    suspend fun recordEvent(id: String, type: String) {
        apiCall {
            http.client.post("listings/$id/events") {
                contentType(ContentType.Application.Json)
                setBody(EventBody(type))
            }
        }
    }

    /** [channel]: phone | whatsapp */
    suspend fun contact(id: String, channel: String): ContactInfo = apiCall {
        http.client.post("listings/$id/contact") {
            contentType(ContentType.Application.Json)
            setBody(ContactBody(channel))
        }.body()
    }

    suspend fun comments(id: String, cursor: String? = null, limit: Int = 20): CommentPage = apiCall {
        http.client.get("listings/$id/comments") {
            parameter("limit", limit)
            cursor?.let { parameter("cursor", it) }
        }.body()
    }

    suspend fun addComment(id: String, body: String) {
        apiCall {
            http.client.post("listings/$id/comments") {
                contentType(ContentType.Application.Json)
                setBody(CommentBody(body))
            }
        }
    }

    suspend fun deleteComment(commentId: String) {
        apiCall { http.client.delete("comments/$commentId") }
    }

    /** [target]: az | ru */
    suspend fun translateListing(id: String, target: String): Translation = apiCall {
        http.client.post("translate") {
            contentType(ContentType.Application.Json)
            setBody(TranslateBody(kind = "listing", id = id, target = target))
        }.body()
    }

    suspend fun startConversation(listingId: String): ConversationRef = apiCall {
        http.client.post("conversations") {
            contentType(ContentType.Application.Json)
            setBody(ConversationBody(listingId))
        }.body()
    }

    suspend fun me(): MeLite = apiCall { http.client.get("me").body() }

    suspend fun districts(lang: String): List<District> = apiCall {
        http.client.get("geo/districts") { parameter("lang", lang) }.body()
    }

    suspend fun similar(category: Category, typeId: Int?): List<ListingCard> {
        val extra = typeId?.let { mapOf("typeId" to it.toString()) } ?: emptyMap()
        val sameType = search.search(category = category, page = 1, limit = 12, extra = extra).items
        // Too few of the same type: widen to the whole category.
        return if (sameType.size >= 4 || typeId == null) sameType
        else (sameType + search.search(category = category, page = 1, limit = 12).items).distinctBy { it.id }
    }

    suspend fun profile(userId: String): PublicProfile = apiCall { http.client.get("users/$userId").body() }

    suspend fun userListings(userId: String, cursor: String? = null, limit: Int = 20): Page<ListingCard> = apiCall {
        http.client.get("users/$userId/listings") {
            parameter("limit", limit)
            cursor?.let { parameter("cursor", it) }
        }.body()
    }

    suspend fun report(targetType: String, targetId: String, reason: String, note: String?): ReportResult = apiCall {
        http.client.post("reports") {
            contentType(ContentType.Application.Json)
            setBody(ReportBody(targetType, targetId, reason, note))
        }.body()
    }
}
