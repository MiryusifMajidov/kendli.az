package az.sifte.feature.post

import az.sifte.core.model.DistrictCenters
import az.sifte.core.model.PriceMode
import az.sifte.core.ui.LatLng
import kotlinx.serialization.KSerializer
import kotlinx.serialization.Serializable
import kotlinx.serialization.descriptors.SerialDescriptor
import kotlinx.serialization.encoding.Decoder
import kotlinx.serialization.encoding.Encoder

/** The four kinds of listing. [api] is the `category` value of POST /listings. */
enum class PostCategory(val api: String) { Land("land"), Machinery("machinery"), Market("market"), Service("service") }

enum class DealType(val api: String) { Sale("sale"), Rent("rent") }

enum class MarketKind(val api: String) { Product("product"), Animal("animal") }

enum class AnimalSex(val api: String) { Male("male"), Female("female") }

enum class MachineryCondition(val api: String) { New("new"), Used("used"), Repair("repair") }

enum class LandFeature { Water, Document, Road, Power }

/** Every unit a seller can price in (packages/shared/src/units.ts). [api] is the value the API stores. */
enum class PostUnit(val api: String) {
    Sot("sot"), Ha("ha"),
    Kq("kq"), Ton("ton"), Eded("eded"), Yeshik("yeshik"), Kise("kise"),
    Bas("bas"),
    Saat("saat"), Gun("gun"), Ay("ay"),
}

/** Units offered per form, matching the enums of apps/api/src/listings/listings.dto.ts. */
object PostUnits {
    val land = listOf(PostUnit.Sot, PostUnit.Ha)
    val product = listOf(PostUnit.Kq, PostUnit.Ton, PostUnit.Eded, PostUnit.Yeshik, PostUnit.Kise)
    val machineryRent = listOf(PostUnit.Saat, PostUnit.Gun, PostUnit.Ay)
    /** UNITS.service. "Razılaşma ilə" is not a unit but priceMode 'negotiable' (see [PostDraft.negotiable]). */
    val service = listOf(PostUnit.Sot, PostUnit.Ha, PostUnit.Saat)
}

/** A row of GET /listing-types. */
data class ListingType(val id: Int, val slug: String, val nameAz: String, val nameRu: String, val isOther: Boolean) {
    fun name(lang: String): String = if (lang == "ru") nameRu else nameAz
}

@Serializable data class District(val id: Int, val name: String, val lat: Double? = null, val lng: Double? = null) {
    /** Where the map should look after this district is picked: the API center, else the seed table. */
    val center: LatLng?
        get() = if (lat != null && lng != null) LatLng(lat, lng) else DistrictCenters.of(id)?.let { LatLng(it.lat, it.lng) }
}

/** A photo already downscaled to a JPEG in the app cache, ready to upload. */
@Serializable data class DraftPhoto(val id: String, val path: String)

@Serializable private class LatLngSurrogate(val lat: Double, val lng: Double)

/** core:ui's [LatLng] is not @Serializable; the draft is saved across process death, pin included. */
object LatLngSerializer : KSerializer<LatLng> {
    override val descriptor: SerialDescriptor = LatLngSurrogate.serializer().descriptor
    override fun serialize(encoder: Encoder, value: LatLng) =
        encoder.encodeSerializableValue(LatLngSurrogate.serializer(), LatLngSurrogate(value.lat, value.lng))
    override fun deserialize(decoder: Decoder): LatLng =
        decoder.decodeSerializableValue(LatLngSurrogate.serializer()).let { LatLng(it.lat, it.lng) }
}

/**
 * Everything the seller typed across the four steps. Numbers stay as text until submit so the fields
 * show exactly what was typed; [PostValidation] parses and checks them.
 */
@Serializable
data class PostDraft(
    val category: PostCategory? = null,
    val dealType: DealType = DealType.Sale,
    val photos: List<DraftPhoto> = emptyList(),
    // Common
    val typeId: Int? = null,
    val otherText: String = "",
    val title: String = "",
    val description: String = "",
    val priceMode: PriceMode = PriceMode.Total,
    val priceText: String = "",
    val quantityText: String = "",
    val unit: PostUnit = PostUnit.Sot,
    // Land
    val landFeatures: Set<LandFeature> = emptySet(),
    // Market
    val marketKind: MarketKind = MarketKind.Product,
    val productName: String = "",
    val wholesale: Boolean = false,
    val minOrder: String = "",
    val delivery: Boolean = false,
    val breed: String = "",
    val ageMonthsText: String = "",
    val sex: AnimalSex? = null,
    val weightKgText: String = "",
    val vaccinated: Boolean = false,
    // Machinery
    val brand: String = "",
    val model: String = "",
    val yearText: String = "",
    val condition: MachineryCondition? = null,
    val engineHoursText: String = "",
    val withDriver: Boolean = false,
    // Service
    val ownEquipment: Boolean = false,
    /** Service price "Razılaşma ilə": no amount is sent (priceMode 'negotiable' in the API). */
    val negotiable: Boolean = false,
    // Place
    val district: District? = null,
    val village: String = "",
    @Serializable(with = LatLngSerializer::class) val point: LatLng? = null,
    /** [point] is the phone's own position ("Mənim yerim"), not a pin placed by hand. */
    val pointFromPhone: Boolean = false,
    /** Land only: the plot outline the seller drew, corner by corner (open ring, at most 200 corners). */
    val boundary: List<@Serializable(with = LatLngSerializer::class) LatLng> = emptyList(),
) {
    /** The outline that will be sent: land only, and only when it is a complete, valid shape. */
    val sendableBoundary: List<LatLng>?
        get() = if (category == PostCategory.Land && boundary.isNotEmpty() && PlotGeometry.problem(boundary) == null) PlotGeometry.normalize(boundary) else null

    /** A land plot outline was started but cannot be sent as it is (too few corners, crossing lines, …). */
    val boundaryProblem: BoundaryProblem?
        get() = if (category == PostCategory.Land && boundary.isNotEmpty()) PlotGeometry.problem(boundary) else null

    /** Something the step-4 map can open on: a plot (land), a pin or a district. */
    val hasPlace: Boolean
        get() = point != null || district != null || (category == PostCategory.Land && boundary.isNotEmpty())

    /** Only services may be priced "Razılaşma ilə". */
    val isNegotiable: Boolean get() = category == PostCategory.Service && negotiable

    val isEmpty: Boolean get() = this == PostDraft()

    /** Services are never rented out; market goods are only sold. */
    val dealTypeApplies: Boolean get() = category == PostCategory.Land || category == PostCategory.Machinery

    val effectiveDealType: DealType get() = if (dealTypeApplies) dealType else DealType.Sale

    /** Machinery for sale is one item; rented machinery and services are priced per one unit of time or area. */
    val fixedQuantity: Boolean
        get() = category == PostCategory.Machinery || category == PostCategory.Service

    val effectiveUnit: PostUnit
        get() = when (category) {
            PostCategory.Machinery -> if (effectiveDealType == DealType.Rent) unit.takeIf { it in PostUnits.machineryRent } ?: PostUnit.Gun else PostUnit.Eded
            PostCategory.Market -> if (marketKind == MarketKind.Animal) PostUnit.Bas else unit.takeIf { it in PostUnits.product } ?: PostUnit.Kq
            PostCategory.Land -> unit.takeIf { it in PostUnits.land } ?: PostUnit.Sot
            PostCategory.Service -> unit.takeIf { it in PostUnits.service } ?: PostUnit.Sot
            null -> unit
        }

    val effectivePriceMode: PriceMode
        get() = when {
            category == PostCategory.Machinery -> if (effectiveDealType == DealType.Rent) PriceMode.Unit else PriceMode.Total
            category == PostCategory.Service -> PriceMode.Unit
            else -> priceMode
        }

    /** Starts the form of [newCategory], keeping the photos and the place. */
    fun withCategory(newCategory: PostCategory): PostDraft =
        if (newCategory == category) this
        else PostDraft(
            category = newCategory,
            dealType = if (newCategory == PostCategory.Land || newCategory == PostCategory.Machinery) dealType else DealType.Sale,
            photos = photos,
            unit = defaultUnit(newCategory, dealType),
            priceMode = if (newCategory == PostCategory.Service) PriceMode.Unit else PriceMode.Total,
            district = district,
            village = village,
            // The exact position of the phone is for land only.
            point = if (pointFromPhone) point?.let { pinFor(newCategory, it) } else point,
            pointFromPhone = pointFromPhone,
            boundary = boundary,
        )

    companion object {
        fun defaultUnit(category: PostCategory, dealType: DealType): PostUnit = when (category) {
            PostCategory.Land -> PostUnit.Sot
            PostCategory.Market -> PostUnit.Kq
            PostCategory.Machinery -> if (dealType == DealType.Rent) PostUnit.Gun else PostUnit.Eded
            PostCategory.Service -> PostUnit.Sot
        }
    }
}
