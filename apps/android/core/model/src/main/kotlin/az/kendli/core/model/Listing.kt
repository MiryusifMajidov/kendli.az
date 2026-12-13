package az.kendli.core.model

import kotlinx.serialization.SerialName
import kotlinx.serialization.Serializable

@Serializable
enum class Category {
    @SerialName("land") Land,
    @SerialName("machinery") Machinery,
    @SerialName("market") Market,
    @SerialName("service") Service,
}

@Serializable
data class ListingCard(
    val id: String,
    val category: Category,
    val dealType: String,
    val title: String,
    val priceTotalQ: Long? = null,
    val priceUnitQ: Long? = null,
    val unit: String? = null,
    val quantity: String? = null,
    val village: String? = null,
    val viewsCount: Int = 0,
    val isVip: Boolean = false,
    /** 400 px WebP of the first photo; a path relative to the site ("/media/..."), resolved by the image loader. */
    val photoUrl: String? = null,
    val districtId: Int? = null,
    val typeId: Int? = null,
) {
    /**
     * The big price on a card. Rent and service prices are per unit with quantity 1: they read "80 ₼ / gün".
     * Null means "Razılaşma ilə" (no price).
     */
    val priceMainLabel: String?
        get() {
            val label = unit?.let { UnitLabelAz[it] ?: it }
            if (label != null && label != "ədəd" && quantity?.toDoubleOrNull() == 1.0) {
                (priceUnitQ ?: priceTotalQ)?.let { return "${formatAzn(it)} / $label" }
            }
            return priceTotalQ?.let { formatAzn(it) }
        }

    /** "425 ₼ / sot" — hidden when a single item is sold (quantity 1 or unit ədəd). */
    val unitPriceLabel: String?
        get() {
            val label = unit?.let { UnitLabelAz[it] ?: it } ?: return null
            if (priceUnitQ == null || label == "ədəd" || quantity?.toDoubleOrNull() == 1.0) return null
            return "${formatAzn(priceUnitQ)} / $label"
        }
}

@Serializable
data class Page<T>(val items: List<T>, val nextCursor: String? = null)

/** Page-numbered results of /search/listings. */
@Serializable
data class SearchPage<T>(val items: List<T>, val total: Int = 0, val page: Int = 1, val limit: Int = 20) {
    val hasMore: Boolean get() = page * limit < total
}
