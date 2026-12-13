package az.kendli.core.model

/**
 * The one rule for a listing's big price, shared by every screen so they cannot drift.
 *
 * Rent and service prices are per unit with quantity 1: they read "80 ₼ / gün", "50 ₼ / hektar".
 * Anything else shows the total. Null means no price ("Razılaşma ilə"): callers print their own string.
 *
 * [unitLabel] is the unit's name in the reader's language; it defaults to the Azerbaijani label.
 */
fun priceMainLabel(
    totalQ: Long?,
    unitQ: Long?,
    unit: String?,
    quantity: Double?,
    unitLabel: String? = unit?.let { UnitLabelAz[it] ?: it },
): String? {
    if (unit != null && unit != "eded" && unitLabel != null && quantity == 1.0) {
        (unitQ ?: totalQ)?.let { return "${formatAzn(it)} / $unitLabel" }
    }
    return totalQ?.let { formatAzn(it) }
}

/** Same rule with the quantity as the API sends it (a decimal string). */
fun priceMainLabel(totalQ: Long?, unitQ: Long?, unit: String?, quantity: String?, unitLabel: String? = unit?.let { UnitLabelAz[it] ?: it }): String? =
    priceMainLabel(totalQ, unitQ, unit, quantity?.toDoubleOrNull(), unitLabel)

/** "425 ₼ / sot" under the big price: hidden for one unit (quantity 1, shown in the big price) and for "ədəd". */
fun unitPriceLabel(unitQ: Long?, unit: String?, quantity: String?, unitLabel: String? = unit?.let { UnitLabelAz[it] ?: it }): String? {
    if (unitQ == null || unit == null || unitLabel == null || unit == "eded" || quantity?.toDoubleOrNull() == 1.0) return null
    return "${formatAzn(unitQ)} / $unitLabel"
}
