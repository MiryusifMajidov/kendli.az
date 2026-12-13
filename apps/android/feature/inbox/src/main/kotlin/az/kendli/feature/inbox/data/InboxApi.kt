package az.kendli.feature.inbox.data

import az.kendli.core.network.KendliHttp
import az.kendli.core.network.absolute
import az.kendli.core.network.apiCall
import io.ktor.client.call.body
import io.ktor.client.request.delete
import io.ktor.client.request.forms.formData
import io.ktor.client.request.forms.submitFormWithBinaryData
import io.ktor.client.request.get
import io.ktor.client.request.parameter
import io.ktor.client.request.post
import io.ktor.client.request.setBody
import io.ktor.http.ContentType
import io.ktor.http.Headers
import io.ktor.http.HttpHeaders
import io.ktor.http.contentType
import java.io.File
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.withContext

/**
 * Inbox endpoints: chat (apps/api/src/chat/chat.controller.ts), notifications
 * (notifications.controller.ts), voice upload (media.controller.ts) and the seller phone reveal.
 */
class InboxApi(private val http: KendliHttp) {

    suspend fun counts(): InboxCountsDto = apiCall { http.client.get("me/inbox-counts").body() }

    suspend fun conversations(): List<ConversationDto> = apiCall { http.client.get("conversations").body() }

    /** GET /conversations/:id: one row in the same shape as the list (404 conversation_not_found for non-members). */
    suspend fun conversation(id: String): ConversationDto = apiCall { http.client.get("conversations/$id").body() }

    suspend fun messages(conversationId: String, cursor: String? = null): MessagePageDto = apiCall {
        http.client.get("conversations/$conversationId/messages") { cursor?.let { parameter("cursor", it) } }.body()
    }

    suspend fun sendText(conversationId: String, text: String): MessageDto = apiCall {
        http.client.post("conversations/$conversationId/messages") {
            contentType(ContentType.Application.Json)
            setBody(TextMessageBody(type = "text", body = text))
        }.body()
    }

    suspend fun sendVoice(conversationId: String, mediaKey: String, durationS: Int): MessageDto = apiCall {
        http.client.post("conversations/$conversationId/messages") {
            contentType(ContentType.Application.Json)
            setBody(VoiceMessageBody(type = "voice", mediaKey = mediaKey, durationS = durationS))
        }.body()
    }

    suspend fun markRead(conversationId: String): MarkReadDto = apiCall {
        http.client.post("conversations/$conversationId/read").body()
    }

    /** M4A (AAC in MPEG-4), as recorded by [az.kendli.feature.inbox.ui.VoiceRecorder]; the API sniffs the bytes. */
    suspend fun uploadVoice(file: File, durationS: Int): VoiceUploadDto {
        val bytes = withContext(Dispatchers.IO) { file.readBytes() }
        return apiCall {
            http.client.submitFormWithBinaryData(
                url = "media/voice",
                formData = formData {
                    append("durationS", durationS.toString())
                    append(
                        "audio",
                        bytes,
                        Headers.build {
                            append(HttpHeaders.ContentType, "audio/mp4")
                            append(HttpHeaders.ContentDisposition, "filename=\"voice.m4a\"")
                        },
                    )
                },
            ).body()
        }
    }

    suspend fun block(userId: String) {
        apiCall { http.client.post("users/$userId/block") }
    }

    suspend fun unblock(userId: String) {
        apiCall { http.client.delete("users/$userId/block") }
    }

    suspend fun notifications(cursor: String? = null, limit: Int = 20): NotificationPageDto = apiCall {
        http.client.get("me/notifications") {
            parameter("limit", limit)
            cursor?.let { parameter("cursor", it) }
        }.body()
    }

    suspend fun markNotificationRead(id: String) {
        apiCall { http.client.post("me/notifications/$id/read") }
    }

    suspend fun markAllNotificationsRead() {
        apiCall { http.client.post("me/notifications/read-all") }
    }

    /** The signed-in user's id (fallback when it cannot be read from the access token). */
    suspend fun myId(): String = apiCall { http.client.get("me").body<MeDto>() }.id

    /** Owner of an active listing, or null when the listing is no longer public. */
    suspend fun listingOwner(listingId: String): ListingOwnerDto.Owner? = runCatching {
        apiCall { http.client.get("listings/$listingId").body<ListingOwnerDto>() }.listing
    }.getOrNull()

    suspend fun contact(listingId: String): ContactDto = apiCall {
        http.client.post("listings/$listingId/contact") {
            contentType(ContentType.Application.Json)
            setBody(ContactBody("phone"))
        }.body()
    }

    /** Media URLs from the API are site-relative ("/media/…"); MediaPlayer needs them absolute. */
    fun absoluteUrl(url: String?): String? = http.absolute(url)
}
