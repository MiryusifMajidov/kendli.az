package az.sifte.feature.listings

import az.sifte.core.model.parseManatText
import az.sifte.core.model.foldAz
import az.sifte.core.model.Decimal
import az.sifte.core.model.Category
import az.sifte.core.model.ListingCard
import az.sifte.core.model.UnitLabelAz
import az.sifte.core.model.formatAzn
import az.sifte.core.model.priceMainLabel
import az.sifte.core.ui.LatLng
import kotlin.math.log2
import kotlinx.serialization.json.JsonArray
import kotlinx.serialization.json.JsonObject
import kotlinx.serialization.json.JsonPrimitive
import kotlinx.serialization.json.buildJsonObject
import kotlinx.serialization.json.contentOrNull
import kotlinx.serialization.json.jsonPrimitive
import kotlinx.serialization.json.put
import kotlinx.serialization.json.putJsonArray

/** The three browse tabs of the bottom bar. */
enum class BrowseTab(val defaultCategory: Category) {
    LandMachinery(Category.Land),
    Market(Category.Market),
    Services(Category.Service),
}

/** "land", "machinery", "market", "service" — the names the API uses. */
val Category.api: String get() = name.lowercase()

fun categoryOf(api: String?): Category? = Category.entries.firstOrNull { it.api == api }

/** Which tab shows a category: land and machinery share one tab. */
fun tabFor(category: Category?): BrowseTab = when (category) {
    Category.Market -> BrowseTab.Market
    Category.Service -> BrowseTab.Services
    else -> BrowseTab.LandMachinery
}

/** Sort orders of GET /search/listings (`sort`). */
enum class BrowseSort(val api: String) {
    Newest("newest"), PriceAsc("price_asc"), PriceDesc("price_desc"), UnitPriceAsc("unit_price_asc");

    companion object { fun of(api: String?) = entries.firstOrNull { it.api == api } ?: Newest }
}

enum class DealType(val api: String?) {
    All(null), Sale("sale"), Rent("rent");

    companion object { fun of(api: String?) = entries.firstOrNull { it.api != null && it.api == api } ?: All }
}

/** Topdan / Pərakəndə for the market. Sent as `wholesale`; the API ignores it until it filters on it. */
enum class Wholesale(val api: String?) { All(null), Wholesale("true"), Retail("false") }

/** Land features of the search API (`features=hasWater,nearRoad`). */
enum class LandFeature(val api: String) {
    HasWater("hasWater"), HasDocument("hasDocument"), NearRoad("nearRoad"), HasPower("hasPower");

    companion object { fun of(api: String) = entries.firstOrNull { it.api == api } }
}

/** Units a seller can price in, per category (mirrors packages/shared/src/units.ts). */
fun unitsFor(category: Category): List<String> = when (category) {
    Category.Land -> listOf("sot", "ha")
    Category.Machinery -> listOf("saat", "gun", "ay")
    Category.Market -> listOf("kq", "ton", "eded", "yeshik", "kise", "bas")
    Category.Service -> listOf("sot", "ha", "saat")
}

/** Big category tiles of the Bazar tab. */
enum class MarketTile(val nameAz: String, val slugs: List<String> = emptyList(), val unit: String? = null, val query: String? = null) {
    Fruit("Meyvə", query = "meyvə"),
    Vegetable("Tərəvəz", query = "tərəvəz"),
    Grain("Taxıl", query = "taxıl"),
    Animal("Heyvan", unit = "bas"),
    Poultry("Quş", slugs = listOf("animal-poultry"), query = "quş"),
    Honey("Bal", query = "bal"),
    Dairy("Süd məhsulları", query = "süd"),
    Feed("Yem", query = "yem"),
}

/** What a tile filters by: a listing type when the API has one, else a unit (animals per head), else words. */
data class TileTarget(val typeId: Int? = null, val unit: String? = null, val query: String? = null)

fun MarketTile.target(types: List<ListingType>): TileTarget {
    val type = types.firstOrNull { !it.isOther && (it.slug in slugs || it.nameAz.equals(nameAz, ignoreCase = true)) }
    return when {
        type != null -> TileTarget(typeId = type.id)
        unit != null -> TileTarget(unit = unit)
        else -> TileTarget(query = query ?: nameAz)
    }
}

/** Every filter of a browse tab. Money in manat and area in sot, exactly as the search API takes them. */
data class BrowseFilters(
    val category: Category,
    val q: String = "",
    val dealType: DealType = DealType.All,
    val typeId: Int? = null,
    val districtId: Int? = null,
    val priceMin: Double? = null,
    val priceMax: Double? = null,
    val unit: String? = null,
    val unitPriceMin: Double? = null,
    val unitPriceMax: Double? = null,
    val areaMinSot: Double? = null,
    val areaMaxSot: Double? = null,
    val features: Set<LandFeature> = emptySet(),
    val sort: BrowseSort = BrowseSort.Newest,
    val wholesale: Wholesale = Wholesale.All,
    val tile: MarketTile? = null,
    val tileTarget: TileTarget? = null,
) {
    private val isLand get() = category == Category.Land
    private val hasUnitPrice get() = unitPriceMin != null || unitPriceMax != null

    val effectiveQuery: String
        get() = listOfNotNull(tileTarget?.query, q.trim().takeIf { it.isNotEmpty() }).joinToString(" ")
    val effectiveTypeId: Int? get() = tileTarget?.typeId ?: typeId
    /** The unit price filter needs a unit; the tile's unit applies when the user chose none. */
    val effectiveUnit: String? get() = unit?.takeIf { hasUnitPrice } ?: tileTarget?.unit ?: unit
    /** Unit prices compare only within one kind of unit (the API converts sot ↔ ha and kq ↔ ton), so that sort needs one. */
    private val searchUnit: String? get() = effectiveUnit ?: if (sort == BrowseSort.UnitPriceAsc) unitsFor(category).first() else null

    /** Filters set inside the "Filtr" sheet, for the badge on its button. */
    val activeCount: Int
        get() = listOf(
            dealType != DealType.All,
            districtId != null,
            priceMin != null || priceMax != null,
            hasUnitPrice,
            isLand && (areaMinSot != null || areaMaxSot != null),
            isLand && features.isNotEmpty(),
            sort != BrowseSort.Newest,
        ).count { it }

    /** True when anything narrows the results, so the empty state can offer "Filtri təmizlə". */
    val isFiltered: Boolean
        get() = activeCount > 0 || effectiveQuery.isNotEmpty() || effectiveTypeId != null || effectiveUnit != null || wholesale != Wholesale.All

    /** Query parameters of GET /search/listings, without category, page and limit. */
    fun searchParams(): Map<String, String> = buildMap {
        effectiveQuery.takeIf { it.isNotEmpty() }?.let { put("q", it.take(100)) }
        dealType.api?.let { put("dealType", it) }
        effectiveTypeId?.let { put("typeId", it.toString()) }
        districtId?.let { put("districtId", it.toString()) }
        priceMin?.let { put("priceMin", plain(it)) }
        priceMax?.let { put("priceMax", plain(it)) }
        val unit = searchUnit
        if (unit != null) {
            put("unit", unit)
            unitPriceMin?.let { put("unitPriceMin", plain(it)) }
            unitPriceMax?.let { put("unitPriceMax", plain(it)) }
        }
        if (isLand) {
            areaMinSot?.let { put("areaMinSot", plain(it)) }
            areaMaxSot?.let { put("areaMaxSot", plain(it)) }
            if (features.isNotEmpty()) put("features", features.sortedBy { it.ordinal }.joinToString(",") { it.api })
        }
        put("sort", sort.api)
        wholesale.api?.let { put("wholesale", it) }
    }

    /** The same filters for GET /listings/map, which has no order; without the category, which goes separately. */
    fun mapParams(): Map<String, String> = searchParams() - "sort" - "wholesale"

    /** Body `query` of POST /me/saved-searches (the API's SearchFilters schema). */
    fun toSavedQuery(): JsonObject = buildJsonObject {
        put("category", category.api)
        effectiveQuery.takeIf { it.isNotEmpty() }?.let { put("q", it.take(100)) }
        dealType.api?.let { put("dealType", it) }
        effectiveTypeId?.let { put("typeId", it) }
        districtId?.let { put("districtId", it) }
        priceMin?.let { put("priceMin", it) }
        priceMax?.let { put("priceMax", it) }
        // The order is not saved, so a unit that is there only for the order would hide listings for no reason.
        val unit = if (sort == BrowseSort.UnitPriceAsc && !hasUnitPrice) tileTarget?.unit else effectiveUnit
        if (unit != null) {
            put("unit", unit)
            unitPriceMin?.let { put("unitPriceMin", it) }
            unitPriceMax?.let { put("unitPriceMax", it) }
        }
        if (isLand) {
            areaMinSot?.let { put("areaMinSot", it) }
            areaMaxSot?.let { put("areaMaxSot", it) }
            if (features.isNotEmpty()) putJsonArray("features") { features.sortedBy { it.ordinal }.forEach { add(JsonPrimitive(it.api)) } }
        }
    }

    /** Everything back to the defaults, keeping only the category the user is looking at. */
    fun cleared(): BrowseFilters = BrowseFilters(category = category)

    /** Switching land ↔ machinery drops filters that only make sense for the old category. */
    fun withCategory(next: Category): BrowseFilters =
        if (next == category) this
        else copy(category = next, typeId = null, unit = null, unitPriceMin = null, unitPriceMax = null, areaMinSot = null, areaMaxSot = null, features = emptySet(), tile = null, tileTarget = null)

    /** The first range where min is above max, if any. */
    fun problem(): FilterProblem? = when {
        inverted(priceMin, priceMax) -> FilterProblem.PriceRange
        inverted(unitPriceMin, unitPriceMax) -> FilterProblem.UnitPriceRange
        inverted(areaMinSot, areaMaxSot) -> FilterProblem.AreaRange
        else -> null
    }

    companion object {
        /** Rebuilds filters from a saved search's query; unknown or invalid values are skipped. */
        fun fromSavedQuery(query: JsonObject): BrowseFilters {
            fun str(key: String) = (query[key] as? JsonPrimitive)?.contentOrNull?.takeIf { it.isNotBlank() }
            fun num(key: String) = str(key)?.toDoubleOrNull()?.takeIf { it >= 0 && it.isFinite() }
            fun int(key: String) = num(key)?.toInt()?.takeIf { it > 0 }
            val features = when (val f = query["features"]) {
                is JsonArray -> f.mapNotNull { runCatching { it.jsonPrimitive.content }.getOrNull() }
                is JsonPrimitive -> f.contentOrNull?.split(',').orEmpty()
                else -> emptyList()
            }.mapNotNull { LandFeature.of(it.trim()) }.toSet()
            val category = categoryOf(str("category")) ?: Category.Land
            val unit = str("unit")?.takeIf { it in UnitLabelAz }
            val unitPriceMin = num("unitPriceMin")
            val unitPriceMax = num("unitPriceMax")
            // A market search by unit alone came from a tile (Heyvan = per head): show it as that tile again.
            val tile = if (category == Category.Market && unit != null && unitPriceMin == null && unitPriceMax == null) {
                MarketTile.entries.firstOrNull { it.unit == unit }
            } else null
            return BrowseFilters(
                category = category,
                q = str("q").orEmpty(),
                dealType = DealType.of(str("dealType")),
                typeId = int("typeId"),
                districtId = int("districtId"),
                priceMin = num("priceMin"),
                priceMax = num("priceMax"),
                unit = if (tile != null) null else unit,
                unitPriceMin = unitPriceMin,
                unitPriceMax = unitPriceMax,
                areaMinSot = num("areaMinSot"),
                areaMaxSot = num("areaMaxSot"),
                features = features,
                sort = BrowseSort.of(str("sort")),
                tile = tile,
                tileTarget = tile?.let { TileTarget(unit = it.unit) },
            )
        }
    }
}

enum class FilterProblem { PriceRange, UnitPriceRange, AreaRange }

private fun inverted(min: Double?, max: Double?) = min != null && max != null && min > max

/** 1000.0 → "1000", 12.5 → "12.5": numbers as a person would type them. */
fun plain(value: Double): String = Decimal.of(value)?.stripped()?.toString() ?: value.toString()

/** The same for a price field: at most 2 decimals, because [parseMoney] reads "1.125" from an older saved search as 1125. */
fun plainMoney(value: Double): String = Decimal.of(value)?.rounded(2)?.stripped()?.toString() ?: value.toString()

/** Parses what the user typed ("1 500,50") into a non-negative number, or null when empty or invalid. */
fun parseAmount(text: String, max: Double = 10_000_000.0): Double? =
    text.replace(" ", "").replace(' '.toString(), "").replace(',', '.').toDoubleOrNull()?.takeIf { it.isFinite() && it >= 0 && it <= max }

/** A price typed in manat, by the shared money rule ("45.000" is 45 thousand); null when empty or invalid. */
fun parseMoney(text: String, max: Double = 10_000_000.0): Double? =
    parseManatText(text)?.let { it / 100.0 }?.takeIf { it <= max }

/** Case- and accent-insensitive "contains" search, so "seki" finds "Şəki". */
internal fun filterDistricts(all: List<District>, query: String): List<District> {
    val q = foldAz(query.trim())
    return if (q.isEmpty()) all else all.filter { foldAz(it.name).contains(q) }
}

/** "100–500", "100+", "0–500" — a short range for labels; null when both ends are empty. */
fun rangeText(min: Double?, max: Double?): String? = when {
    min != null && max != null -> "${plain(min)}–${plain(max)}"
    min != null -> "${plain(min)}+"
    max != null -> "0–${plain(max)}"
    else -> null
}

/** Azerbaijan including Nakhchivan, the area GET /listings/map accepts. */
object AzBounds {
    const val MIN_LNG = 44.0
    const val MIN_LAT = 38.0
    const val MAX_LNG = 51.0
    const val MAX_LAT = 42.0
    val whole: String get() = "44,38,51,42"
}

/** Clamps the visible map to Azerbaijan and formats it as the API's bbox; null when nothing is left. */
fun clampBbox(west: Double, south: Double, east: Double, north: Double): String? {
    if (listOf(west, south, east, north).any { it.isNaN() }) return null
    val w = west.coerceIn(AzBounds.MIN_LNG, AzBounds.MAX_LNG)
    val e = east.coerceIn(AzBounds.MIN_LNG, AzBounds.MAX_LNG)
    val s = south.coerceIn(AzBounds.MIN_LAT, AzBounds.MAX_LAT)
    val n = north.coerceIn(AzBounds.MIN_LAT, AzBounds.MAX_LAT)
    if (w >= e || s >= n) return null
    // Always five decimals and a point, whatever the phone's language.
    fun f(v: Double): String {
        val rounded = Decimal.of(v)!!.rounded(5).toString()
        val point = rounded.indexOf('.')
        return if (point < 0) "$rounded.00000" else rounded.padEnd(point + 6, '0')
    }
    return "${f(w)},${f(s)},${f(e)},${f(n)}"
}

/** The part of the world a map shows, in degrees. */
internal data class MapArea(val west: Double, val south: Double, val east: Double, val north: Double) {
    /** Centre and web-mercator zoom (256-pixel tiles) that show this area on a map [widthPx] wide. */
    fun camera(widthPx: Int): MapCamera? {
        if (widthPx <= 0 || east <= west) return null
        return MapCamera(LatLng((south + north) / 2, (west + east) / 2), log2(360.0 * widthPx / (256.0 * (east - west))))
    }
}

internal data class MapCamera(val center: LatLng, val zoom: Double)

/** "40 ₼ / sot" for a service card: the price basis, even when only one unit is offered (shared rule, quantity 1). */
fun servicePriceLabel(card: ListingCard, unitLabel: String? = card.unit?.let { UnitLabelAz[it] ?: it }): String? =
    priceMainLabel(card.priceTotalQ, card.priceUnitQ, card.unit, 1.0, unitLabel)

/** Map points carry no quantity: total == unit price means one unit (rent/service "80 ₼ / gün"). */
private fun MapPoint.impliedQuantity(): Double? =
    if (priceTotalQ != null && priceUnitQ != null && priceUnitQ > 0) priceTotalQ.toDouble() / priceUnitQ else null

/** Big price of a map point by the shared rule; null when only a unit price is known. */
fun mapPointMainPrice(point: MapPoint, unitLabel: String? = point.unit?.let { UnitLabelAz[it] ?: it }): String? =
    priceMainLabel(point.priceTotalQ, point.priceUnitQ, point.unit, point.impliedQuantity(), unitLabel)

/** Short price for a map pin: the shared main price, else unit price, else null (the screen shows "Razılaşma"). */
fun pinPrice(point: MapPoint): String? {
    val unit = point.unit?.let { UnitLabelAz[it] ?: it }
    return mapPointMainPrice(point)
        ?: if (point.priceUnitQ != null && unit != null) "${formatAzn(point.priceUnitQ)} / $unit" else null
}
