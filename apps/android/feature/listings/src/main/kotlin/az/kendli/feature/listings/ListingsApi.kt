package az.kendli.feature.listings

import az.kendli.core.network.KendliHttp
import az.kendli.core.network.apiCall
import io.ktor.client.call.body
import io.ktor.client.request.delete
import io.ktor.client.request.get
import io.ktor.client.request.parameter
import io.ktor.client.request.post
import io.ktor.client.request.setBody
import io.ktor.http.ContentType
import io.ktor.http.contentType
import kotlinx.serialization.Serializable
import kotlinx.serialization.json.JsonObject
import java.util.Locale

/** GET /geo/districts → [{ id, name, kind }], already in the requested language. */
@Serializable
data class District(val id: Int, val name: String, val kind: String? = null)

/** GET /listing-types → rows of the listing_types table. */
@Serializable
data class ListingType(
    val id: Int,
    val category: String,
    val slug: String,
    val nameAz: String,
    val nameRu: String,
    val isOther: Boolean = false,
    val sort: Int = 100,
) {
    fun name(russian: Boolean): String = if (russian) nameRu else nameAz
}

/** GET /listings/map → one price pin. */
@Serializable
data class MapPoint(
    val id: String,
    val title: String,
    val priceTotalQ: Long? = null,
    val priceUnitQ: Long? = null,
    val unit: String? = null,
    val lat: Double,
    val lng: Double,
)

/** GET /me/saved-searches → { id, label, query, createdAt }; [query] holds the filters as the API validated them. */
@Serializable
data class SavedSearch(val id: String, val label: String, val query: JsonObject = JsonObject(emptyMap()), val createdAt: String? = null)

@Serializable
private data class CreateSavedSearchBody(val label: String, val query: JsonObject)

@Serializable
private data class ContactBody(val channel: String)

/** POST /listings/:id/contact → the seller's number, revealed only on tap. */
@Serializable
data class ContactInfo(val phone: String, val whatsappUrl: String? = null)

/** GET /search/suggest → one suggestion row (see the search suggest contract). */
@Serializable
data class SuggestItem(val text: String, val kind: String? = null, val category: String? = null, val typeId: Int? = null)

/** What the server understood from the words (district, category, price, area); not applied automatically yet. */
@Serializable
data class SuggestParsed(val districtId: Int? = null, val category: String? = null, val priceMaxQ: Long? = null, val areaSot: Double? = null)

/** GET /search/suggest?q=&lang= → suggestions, a possible spelling fix and parsed filters. */
@Serializable
data class SuggestResponse(
    val suggestions: List<SuggestItem> = emptyList(),
    val didYouMean: String? = null,
    val parsed: SuggestParsed? = null,
)

/** Endpoints the browse tabs use besides the shared search (KendliApi.search). */
class ListingsApi(private val http: KendliHttp) {

    private fun lang(): String = if (Locale.getDefault().language == "ru") "ru" else "az"

    suspend fun districts(): List<District> = apiCall {
        http.client.get("geo/districts") { parameter("lang", lang()) }.body()
    }

    suspend fun types(category: String): List<ListingType> = apiCall {
        http.client.get("listing-types") { parameter("category", category) }.body()
    }

    /** [bbox] is "minLng,minLat,maxLng,maxLat" inside Azerbaijan (see [clampBbox]). */
    suspend fun mapPoints(bbox: String, category: String?): List<MapPoint> = apiCall {
        http.client.get("listings/map") {
            parameter("bbox", bbox)
            category?.let { parameter("category", it) }
        }.body()
    }

    /** Suggestions while typing. Newer endpoint: callers must treat any failure (404 included) as "no suggestions". */
    suspend fun suggest(q: String, lang: String = lang()): SuggestResponse = apiCall {
        http.client.get("search/suggest") {
            parameter("q", q.take(100))
            parameter("lang", lang)
        }.body()
    }

    suspend fun savedSearches(): List<SavedSearch> = apiCall {
        http.client.get("me/saved-searches").body()
    }

    suspend fun createSavedSearch(label: String, query: JsonObject): SavedSearch = apiCall {
        http.client.post("me/saved-searches") {
            contentType(ContentType.Application.Json)
            setBody(CreateSavedSearchBody(label, query))
        }.body()
    }

    suspend fun deleteSavedSearch(id: String) {
        apiCall { http.client.delete("me/saved-searches/$id") }
    }

    suspend fun contact(listingId: String, channel: String = "phone"): ContactInfo = apiCall {
        http.client.post("listings/$listingId/contact") {
            contentType(ContentType.Application.Json)
            setBody(ContactBody(channel))
        }.body()
    }
}
