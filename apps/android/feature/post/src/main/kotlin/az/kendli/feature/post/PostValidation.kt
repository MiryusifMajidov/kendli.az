package az.kendli.feature.post

import az.kendli.core.model.PriceMode
import az.kendli.core.model.PriceResult
import az.kendli.core.model.derivePrice
import java.math.BigDecimal
import java.math.RoundingMode

/** Limits copied from apps/api/src/listings/listings.dto.ts and apps/api/src/media/media.helpers.ts. */
object PostLimits {
    const val TITLE_MIN = 3
    const val TITLE_MAX = 60
    const val DESCRIPTION_MAX = 1000
    const val OTHER_TEXT_MIN = 2
    const val OTHER_TEXT_MAX = 40
    const val PRODUCT_NAME_MAX = 60
    const val MIN_ORDER_MAX = 30
    const val BREED_MAX = 40
    const val BRAND_MAX = 40
    const val MODEL_MAX = 40
    const val VILLAGE_MAX = 80
    const val YEAR_MIN = 1950
    const val YEAR_MAX = 2100
    /** 100 million manat (MAX_PRICE_Q). */
    const val MAX_PRICE_Q = 10_000_000_000L
    const val MAX_QUANTITY = 1_000_000_000.0
    const val QUANTITY_DECIMALS = 3
    const val MAX_PHOTOS = 10
    const val MAX_AGE_MONTHS = 600
    const val MAX_WEIGHT_KG = 100_000
    const val MAX_ENGINE_HOURS = 1_000_000
    const val MAX_ANIMALS = 100_000
    /** The API's `location` must fall inside this box. */
    const val LAT_MIN = 38.0
    const val LAT_MAX = 42.0
    const val LNG_MIN = 44.0
    const val LNG_MAX = 51.0
}

enum class PostField {
    Type, OtherText, Title, Description, Quantity, Price,
    ProductName, MinOrder, Breed, AgeMonths, WeightKg,
    Brand, Model, Year, EngineHours, District, Village,
}

enum class FieldError { Required, TooShort, TooLong, Invalid, TooManyDecimals, TooBig, OutOfRange, PriceTooSmall }

/** Money: integer qəpik everywhere (1 ₼ = 100 q). */
object Qepik {
    /**
     * "425" → 42 500, "425,5" → 42 550, "85 000" → 8 500 000. Manat × 100, rounded half-up to a whole qəpik.
     * Returns null for anything that is not a positive amount.
     */
    fun fromManatText(text: String): Long? {
        val n = parseDecimal(text) ?: return null
        if (n.signum() <= 0) return null
        val q = n.movePointRight(2).setScale(0, RoundingMode.HALF_UP)
        if (q.signum() <= 0 || q > BigDecimal.valueOf(Long.MAX_VALUE / 2)) return null
        return q.longValueExact()
    }
}

/** Accepts digits with a comma or dot as the decimal mark and spaces as thousands separators. */
internal fun parseDecimal(text: String): BigDecimal? {
    val clean = text.trim().replace(" ", "").replace(" ", "").replace(',', '.')
    if (clean.isEmpty() || !clean.matches(Regex("""\d+(\.\d*)?|\.\d+"""))) return null
    return runCatching { BigDecimal(clean) }.getOrNull()
}

/** Whole non-negative number, or null. */
internal fun parseWhole(text: String): Long? {
    val clean = text.trim().replace(" ", "")
    if (clean.isEmpty() || !clean.all { it.isDigit() } || clean.length > 12) return null
    return clean.toLongOrNull()
}

/** Keeps only what can be part of a decimal number, so the keyboard cannot put letters in a price. */
fun sanitizeDecimalInput(text: String, maxLength: Int = 15): String =
    text.filter { it.isDigit() || it == ',' || it == '.' || it == ' ' }.take(maxLength)

fun sanitizeWholeInput(text: String, maxLength: Int = 9): String = text.filter { it.isDigit() }.take(maxLength)

object PostValidation {

    fun quantityError(text: String, wholeOnly: Boolean): FieldError? {
        if (text.isBlank()) return FieldError.Required
        val n = parseDecimal(text) ?: return FieldError.Invalid
        if (n.signum() <= 0) return FieldError.Invalid
        if (wholeOnly && n.stripTrailingZeros().scale() > 0) return FieldError.Invalid
        if (n.stripTrailingZeros().scale() > PostLimits.QUANTITY_DECIMALS) return FieldError.TooManyDecimals
        val max = if (wholeOnly) PostLimits.MAX_ANIMALS.toDouble() else PostLimits.MAX_QUANTITY
        if (n.toDouble() > max) return FieldError.TooBig
        return null
    }

    /** The quantity the API receives: typed for land and market, 1 for machinery and services. */
    fun quantityOf(draft: PostDraft): Double? =
        if (draft.fixedQuantity) 1.0
        else if (quantityError(draft.quantityText, wholeOnly = draft.marketKind == MarketKind.Animal && draft.category == PostCategory.Market) != null) null
        else parseDecimal(draft.quantityText)?.toDouble()

    /** Total and per-unit price, or null while the price or quantity is missing or invalid. */
    fun priceOf(draft: PostDraft): PriceResult? {
        if (draft.isNegotiable) return null
        val amountQ = Qepik.fromManatText(draft.priceText) ?: return null
        val quantity = quantityOf(draft) ?: return null
        return derivePrice(draft.effectivePriceMode, amountQ, quantity)
    }

    fun priceError(draft: PostDraft): FieldError? {
        if (draft.priceText.isBlank()) return FieldError.Required
        val amountQ = Qepik.fromManatText(draft.priceText) ?: return FieldError.Invalid
        if (amountQ > PostLimits.MAX_PRICE_Q) return FieldError.TooBig
        val quantity = quantityOf(draft) ?: return null // the quantity field shows its own error
        val price = derivePrice(draft.effectivePriceMode, amountQ, quantity) ?: return FieldError.PriceTooSmall
        if (price.totalQ > PostLimits.MAX_PRICE_Q) return FieldError.TooBig
        return null
    }

    private fun text(value: String, max: Int, min: Int = 0, required: Boolean = false): FieldError? {
        val t = value.trim()
        if (t.isEmpty()) return if (required) FieldError.Required else null
        if (t.length < min) return FieldError.TooShort
        if (t.length > max) return FieldError.TooLong
        return null
    }

    private fun whole(value: String, range: LongRange): FieldError? {
        if (value.isBlank()) return null
        val n = parseWhole(value) ?: return FieldError.Invalid
        return if (n in range) null else FieldError.OutOfRange
    }

    /** Whether the chosen form uses the type chips (product sellers name their product instead). */
    fun usesTypes(draft: PostDraft): Boolean =
        draft.category != PostCategory.Market || draft.marketKind == MarketKind.Animal

    /** Types offered to the seller for the current form. Market types in the API are animals. */
    fun typesFor(draft: PostDraft, all: List<ListingType>): List<ListingType> = when (draft.category) {
        PostCategory.Market -> if (draft.marketKind == MarketKind.Animal) all.filter { it.slug.startsWith("animal-") || it.isOther } else emptyList()
        null -> emptyList()
        else -> all
    }

    /** Step 3: every field error. An empty map means "Davam et" may be pressed. */
    fun details(draft: PostDraft, types: List<ListingType>, currentYear: Int): Map<PostField, FieldError> {
        val errors = linkedMapOf<PostField, FieldError>()
        fun put(field: PostField, error: FieldError?) { if (error != null) errors[field] = error }
        val category = draft.category ?: return mapOf(PostField.Type to FieldError.Required)

        if (usesTypes(draft)) {
            val type = types.firstOrNull { it.id == draft.typeId }
            if (type == null) put(PostField.Type, FieldError.Required)
            else if (type.isOther) put(PostField.OtherText, text(draft.otherText, PostLimits.OTHER_TEXT_MAX, PostLimits.OTHER_TEXT_MIN, required = true))
        }
        put(PostField.Title, text(draft.title, PostLimits.TITLE_MAX, PostLimits.TITLE_MIN, required = true))
        put(PostField.Description, text(draft.description, PostLimits.DESCRIPTION_MAX))
        if (!draft.fixedQuantity) {
            val animals = category == PostCategory.Market && draft.marketKind == MarketKind.Animal
            put(PostField.Quantity, quantityError(draft.quantityText, wholeOnly = animals))
        }
        if (!draft.isNegotiable) put(PostField.Price, priceError(draft))

        when (category) {
            PostCategory.Market -> if (draft.marketKind == MarketKind.Product) {
                put(PostField.ProductName, text(draft.productName, PostLimits.PRODUCT_NAME_MAX))
                put(PostField.MinOrder, text(draft.minOrder, PostLimits.MIN_ORDER_MAX))
            } else {
                put(PostField.Breed, text(draft.breed, PostLimits.BREED_MAX))
                put(PostField.AgeMonths, whole(draft.ageMonthsText, 0L..PostLimits.MAX_AGE_MONTHS))
                put(PostField.WeightKg, whole(draft.weightKgText, 1L..PostLimits.MAX_WEIGHT_KG))
            }
            PostCategory.Machinery -> {
                put(PostField.Brand, text(draft.brand, PostLimits.BRAND_MAX))
                put(PostField.Model, text(draft.model, PostLimits.MODEL_MAX))
                put(PostField.Year, whole(draft.yearText, PostLimits.YEAR_MIN.toLong()..minOf(PostLimits.YEAR_MAX, currentYear + 1).toLong()))
                put(PostField.EngineHours, whole(draft.engineHoursText, 0L..PostLimits.MAX_ENGINE_HOURS))
            }
            else -> Unit
        }
        return errors
    }

    /** Step 4: a district is required so buyers nearby can find the listing. */
    fun place(draft: PostDraft): Map<PostField, FieldError> {
        val errors = linkedMapOf<PostField, FieldError>()
        if (draft.district == null) errors[PostField.District] = FieldError.Required
        text(draft.village, PostLimits.VILLAGE_MAX)?.let { errors[PostField.Village] = it }
        return errors
    }

    fun insideAzerbaijan(lat: Double, lng: Double): Boolean =
        lat in PostLimits.LAT_MIN..PostLimits.LAT_MAX && lng in PostLimits.LNG_MIN..PostLimits.LNG_MAX

    /**
     * The POST /listings body. Null when the draft is not valid yet — callers check [details] and [place]
     * first, so null here means a programming error rather than a user mistake.
     */
    fun buildRequest(draft: PostDraft, types: List<ListingType>, currentYear: Int): CreateListingBody? {
        val category = draft.category ?: return null
        if (details(draft, types, currentYear).isNotEmpty() || place(draft).isNotEmpty()) return null
        val negotiable = draft.isNegotiable
        // "Razılaşma ilə": the API wants no amountQ at all, and quantity is optional, so neither is sent.
        val amountQ = if (negotiable) null else Qepik.fromManatText(draft.priceText) ?: return null
        val quantity = if (negotiable) null else quantityOf(draft) ?: return null
        val type = if (usesTypes(draft)) types.firstOrNull { it.id == draft.typeId } else null
        fun opt(s: String) = s.trim().takeIf { it.isNotEmpty() }
        val unit = draft.effectiveUnit
        return CreateListingBody(
            category = category.api,
            dealType = draft.effectiveDealType.api,
            title = draft.title.trim(),
            description = draft.description.trim(),
            typeId = type?.id,
            otherText = if (type?.isOther == true) opt(draft.otherText) else null,
            priceMode = when {
                negotiable -> "negotiable"
                draft.effectivePriceMode == PriceMode.Unit -> "unit"
                else -> "total"
            },
            amountQ = amountQ,
            quantity = quantity,
            unit = unit.api,
            districtId = draft.district?.id,
            village = opt(draft.village),
            location = draft.point?.takeIf { insideAzerbaijan(it.lat, it.lng) }?.let { LocationBody(it.lat, it.lng) },
            land = if (category == PostCategory.Land) LandBody(
                hasWater = LandFeature.Water in draft.landFeatures,
                hasDocument = LandFeature.Document in draft.landFeatures,
                nearRoad = LandFeature.Road in draft.landFeatures,
                hasPower = LandFeature.Power in draft.landFeatures,
            ) else null,
            machinery = if (category == PostCategory.Machinery) MachineryBody(
                brand = opt(draft.brand),
                model = opt(draft.model),
                year = parseWhole(draft.yearText)?.toInt(),
                condition = draft.condition?.api,
                engineHours = parseWhole(draft.engineHoursText)?.toInt(),
                withDriver = if (draft.effectiveDealType == DealType.Rent) draft.withDriver else null,
            ) else null,
            market = if (category == PostCategory.Market) {
                if (draft.marketKind == MarketKind.Product) MarketBody(
                    kind = MarketKind.Product.api,
                    productName = opt(draft.productName),
                    wholesale = draft.wholesale,
                    minOrder = opt(draft.minOrder),
                    delivery = draft.delivery,
                ) else MarketBody(
                    kind = MarketKind.Animal.api,
                    breed = opt(draft.breed),
                    ageMonths = parseWhole(draft.ageMonthsText)?.toInt(),
                    sex = draft.sex?.api,
                    weightKg = parseWhole(draft.weightKgText)?.toInt(),
                    vaccinated = draft.vaccinated,
                )
            } else null,
            service = if (category == PostCategory.Service) ServiceBody(ownEquipment = draft.ownEquipment) else null,
            // Without a pin the server puts the listing at the plot's centroid.
            boundary = draft.sendableBoundary?.let(PlotGeometry::toLngLat),
        )
    }
}
