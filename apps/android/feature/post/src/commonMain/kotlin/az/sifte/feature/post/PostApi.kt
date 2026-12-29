package az.sifte.feature.post

import kotlinx.coroutines.IO
import kotlinx.io.buffered
import kotlinx.io.files.Path
import kotlinx.io.files.SystemFileSystem
import kotlinx.io.readByteArray
import az.sifte.core.network.ApiException
import az.sifte.core.network.SifteHttp
import az.sifte.core.network.SifteJson
import az.sifte.core.network.apiCall
import io.ktor.client.call.body
import io.ktor.client.plugins.ResponseException
import io.ktor.client.plugins.timeout
import io.ktor.client.request.forms.formData
import io.ktor.client.request.forms.submitFormWithBinaryData
import io.ktor.client.request.get
import io.ktor.client.request.parameter
import io.ktor.client.request.post
import io.ktor.client.request.setBody
import io.ktor.client.statement.bodyAsText
import io.ktor.http.ContentType
import io.ktor.http.Headers
import io.ktor.http.HttpHeaders
import io.ktor.http.contentType
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.withContext
import kotlinx.serialization.Serializable
import kotlinx.serialization.json.contentOrNull
import kotlinx.serialization.json.jsonObject
import kotlinx.serialization.json.jsonPrimitive

// ---- Request bodies: POST /listings (apps/api/src/listings/listings.dto.ts, CreateListing) ----

@Serializable data class LocationBody(val lat: Double, val lng: Double)

@Serializable data class LandBody(
    val hasWater: Boolean = false,
    val hasDocument: Boolean = false,
    val nearRoad: Boolean = false,
    val hasPower: Boolean = false,
)

@Serializable data class MachineryBody(
    val brand: String? = null,
    val model: String? = null,
    val year: Int? = null,
    /** new | used | repair */
    val condition: String? = null,
    val engineHours: Int? = null,
    val withDriver: Boolean? = null,
)

@Serializable data class MarketBody(
    /** product | animal */
    val kind: String,
    val productName: String? = null,
    val wholesale: Boolean? = null,
    val minOrder: String? = null,
    val delivery: Boolean? = null,
    val breed: String? = null,
    val ageMonths: Int? = null,
    /** male | female */
    val sex: String? = null,
    val weightKg: Int? = null,
    val vaccinated: Boolean? = null,
)

@Serializable data class ServiceBody(val ownEquipment: Boolean = false)

/** Only the detail object of [category] is set; the others stay null and are left out of the JSON. */
@Serializable data class CreateListingBody(
    val category: String,
    val dealType: String,
    val title: String,
    val description: String,
    val typeId: Int? = null,
    val otherText: String? = null,
    /** total | unit | negotiable (services only) */
    val priceMode: String,
    /** Left out (null) only when priceMode is 'negotiable'. */
    val amountQ: Long? = null,
    /** Left out (null) only when priceMode is 'negotiable'. */
    val quantity: Double? = null,
    val unit: String,
    val districtId: Int? = null,
    val village: String? = null,
    val location: LocationBody? = null,
    val land: LandBody? = null,
    val machinery: MachineryBody? = null,
    val market: MarketBody? = null,
    val service: ServiceBody? = null,
    /** Land only: the plot outline as [lng, lat] pairs (GeoJSON order), open ring; the server closes it. */
    val boundary: List<List<Double>>? = null,
    /** A UUID: the server answers a repeated one with the listing it already made. See [withClientId]. */
    val clientId: String? = null,
)

// ---- Responses ----

/** Listings are published at once (MODERATION_MODE=post): status is "active". */
@Serializable data class CreatedListing(val id: String, val status: String = "active")

/** 400 invalid_boundary from POST /listings; [reason] is too_few_points, outside_azerbaijan, self_intersecting, … */
class BoundaryRejected(val reason: String) : Exception("invalid_boundary $reason")

@Serializable private data class ListingTypeDto(
    val id: Int,
    val category: String? = null,
    val slug: String = "",
    val nameAz: String,
    val nameRu: String = "",
    val isOther: Boolean = false,
)

/** [center] is read if the API sends one; otherwise the seed table in DistrictCenters is used. */
@Serializable private data class DistrictDto(val id: Int, val name: String, val kind: String? = null, val center: CenterDto? = null) {
    fun toDistrict() = District(id, name, center?.lat, center?.lng)
}
@Serializable private data class CenterDto(val lat: Double, val lng: Double)
@Serializable private data class VillageDto(val id: Int, val name: String)
@Serializable private data class ReverseDto(val district: DistrictDto? = null)

/** The endpoints the posting wizard calls. Every call runs on the IO dispatcher. */
class PostApi(private val http: SifteHttp) {

    /** GET /listing-types?category= — sorted by the server; "Digər" (isOther) comes last. */
    suspend fun listingTypes(category: PostCategory): List<ListingType> = io {
        http.client.get("listing-types") { parameter("category", category.api) }.body<List<ListingTypeDto>>()
            .map { ListingType(it.id, it.slug, it.nameAz, it.nameRu.ifBlank { it.nameAz }, it.isOther) }
    }

    /** GET /geo/districts?lang= */
    suspend fun districts(lang: String): List<District> = io {
        http.client.get("geo/districts") { parameter("lang", lang) }.body<List<DistrictDto>>().map { it.toDistrict() }
    }

    /** GET /geo/districts/:id/villages?q=&lang= — village names only. */
    suspend fun villages(districtId: Int, query: String, lang: String): List<String> = io {
        http.client.get("geo/districts/$districtId/villages") {
            if (query.isNotBlank()) parameter("q", query.trim().take(60))
            parameter("lang", lang)
        }.body<List<VillageDto>>().map { it.name }
    }

    /** GET /geo/reverse?lat=&lng=&lang= — the nearest district, or null when the point is far from any. */
    suspend fun reverse(lat: Double, lng: Double, lang: String): District? = io {
        http.client.get("geo/reverse") {
            parameter("lat", lat)
            parameter("lng", lng)
            parameter("lang", lang)
        }.body<ReverseDto>().district?.toDistrict()
    }

    /**
     * POST /listings — the listing goes live at once. A rejected plot outline comes back as [BoundaryRejected]
     * (its `reason` is not part of [ApiException], so the error body is read here).
     */
    suspend fun create(body: CreateListingBody): CreatedListing = withContext(Dispatchers.IO) {
        try {
            http.client.post("listings") {
                contentType(ContentType.Application.Json)
                setBody(body)
            }.body<CreatedListing>()
        } catch (e: ResponseException) {
            val json = runCatching { SifteJson.parseToJsonElement(e.response.bodyAsText()).jsonObject }.getOrNull()
            val code = json?.get("code")?.jsonPrimitive?.contentOrNull
            if (code == "invalid_boundary") throw BoundaryRejected(json?.get("reason")?.jsonPrimitive?.contentOrNull.orEmpty())
            throw ApiException(e.response.status.value, code ?: "unknown")
        }
    }

    /** POST /media/listings/:id/photos — multipart field "photos"; one JPEG per call so progress can be shown. */
    suspend fun uploadPhoto(listingId: String, path: String) {
        io {
            val bytes = SystemFileSystem.source(Path(path)).buffered().use { it.readByteArray() }
            http.client.submitFormWithBinaryData(
                url = "media/listings/$listingId/photos",
                formData = formData {
                    append("photos", bytes, Headers.build {
                        append(HttpHeaders.ContentType, "image/jpeg")
                        append(HttpHeaders.ContentDisposition, "filename=\"${Path(path).name}\"")
                    })
                },
            ) {
                // Rural 3G: a 1 MB photo can take far longer than the client's default 20 s.
                timeout { requestTimeoutMillis = 120_000; socketTimeoutMillis = 60_000 }
            }
            Unit
        }
    }

    private suspend fun <T> io(block: suspend () -> T): T = withContext(Dispatchers.IO) { apiCall(block) }
}
