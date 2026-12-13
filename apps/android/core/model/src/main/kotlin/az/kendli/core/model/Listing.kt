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
) {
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
