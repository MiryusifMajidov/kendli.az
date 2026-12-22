package az.sifte.feature.feed.data

import az.sifte.core.model.Category
import az.sifte.core.model.ListingCard
import az.sifte.core.model.SearchPage
import az.sifte.core.network.SifteApi
import az.sifte.core.network.SifteHttp
import az.sifte.core.network.apiCall
import io.ktor.client.call.body
import io.ktor.client.request.delete
import io.ktor.client.request.get
import io.ktor.client.request.parameter
import io.ktor.client.request.post
import io.ktor.client.request.put
import io.ktor.client.request.setBody
import io.ktor.http.ContentType
import io.ktor.http.contentType

/** Liking and saving use the same PUT / DELETE pair of endpoints. */
enum class Reaction(val path: String) { Like("like"), Save("save") }

/** Every endpoint the feed talks to. All calls throw [az.sifte.core.network.ApiException] on HTTP errors. */
class FeedApi(private val http: SifteHttp, private val search: SifteApi) {

    suspend fun page(category: Category?, page: Int): SearchPage<ListingCard> =
        search.search(category = category, page = page, limit = PAGE_SIZE)

    suspend fun full(id: String): FeedFull = apiCall { http.client.get("listings/$id/full").body() }

    suspend fun engagement(id: String): Engagement = apiCall { http.client.get("listings/$id/engagement").body() }

    suspend fun setReaction(id: String, reaction: Reaction, on: Boolean) {
        apiCall {
            if (on) http.client.put("listings/$id/${reaction.path}") else http.client.delete("listings/$id/${reaction.path}")
        }
    }

    /** [type]: view | share (phone clicks are counted by the contact endpoint itself). */
    suspend fun recordEvent(id: String, type: String) {
        apiCall {
            http.client.post("listings/$id/events") {
                contentType(ContentType.Application.Json)
                setBody(EventBody(type))
            }
        }
    }

    suspend fun comments(id: String, cursor: String?): CommentPage = apiCall {
        http.client.get("listings/$id/comments") {
            cursor?.let { parameter("cursor", it) }
            parameter("limit", COMMENTS_PAGE_SIZE)
        }.body()
    }

    suspend fun addComment(id: String, body: String): CreatedComment = apiCall {
        http.client.post("listings/$id/comments") {
            contentType(ContentType.Application.Json)
            setBody(CommentBody(body))
        }.body()
    }

    suspend fun deleteComment(commentId: String) {
        apiCall { http.client.delete("comments/$commentId") }
    }

    /** Reveals the seller's phone. Works for guests too. */
    suspend fun contact(id: String): ContactInfo = apiCall {
        http.client.post("listings/$id/contact") {
            contentType(ContentType.Application.Json)
            setBody(ContactBody("phone"))
        }.body()
    }

    suspend fun startConversation(listingId: String): ConversationRef = apiCall {
        http.client.post("conversations") {
            contentType(ContentType.Application.Json)
            setBody(ConversationBody(listingId))
        }.body()
    }

    /** [target]: az | ru. Answers 503 translation_unavailable while no translator is configured. */
    suspend fun translateListing(id: String, target: String): Translated = apiCall {
        http.client.post("translate") {
            contentType(ContentType.Application.Json)
            setBody(TranslateBody(kind = "listing", id = id, target = target))
        }.body()
    }

    suspend fun me(): FeedMe = apiCall { http.client.get("me").body() }

    companion object {
        const val PAGE_SIZE = 20
        const val COMMENTS_PAGE_SIZE = 20
    }
}
