package az.sifte.core.ui

import androidx.compose.runtime.Composable
import androidx.compose.ui.res.stringResource
import az.sifte.core.model.ListingCard
import az.sifte.core.model.priceMainLabel
import az.sifte.core.model.unitPriceLabel

/** A unit code ("ha", "gun") in the app language: "hektar" / "га". Unknown codes are shown as they are. */
@Composable
fun unitLabel(code: String): String = when (code) {
    "sot" -> stringResource(R.string.ui_unit_sot)
    "ha" -> stringResource(R.string.ui_unit_ha)
    "kq" -> stringResource(R.string.ui_unit_kq)
    "ton" -> stringResource(R.string.ui_unit_ton)
    "eded" -> stringResource(R.string.ui_unit_eded)
    "yeshik" -> stringResource(R.string.ui_unit_yeshik)
    "kise" -> stringResource(R.string.ui_unit_kise)
    "bas" -> stringResource(R.string.ui_unit_bas)
    "saat" -> stringResource(R.string.ui_unit_saat)
    "gun" -> stringResource(R.string.ui_unit_gun)
    "ay" -> stringResource(R.string.ui_unit_ay)
    else -> code
}

/** The big price by the shared rule ("50 ₼ / hektar" for one unit), unit in the app language; null = negotiable. */
@Composable
fun localizedMainPrice(totalQ: Long?, unitQ: Long?, unit: String?, quantity: String?): String? =
    priceMainLabel(totalQ, unitQ, unit, quantity, unitLabel = unit?.let { unitLabel(it) })

/** [localizedMainPrice] for a card. */
@Composable
fun ListingCard.localizedMainPrice(): String? = localizedMainPrice(priceTotalQ, priceUnitQ, unit, quantity)

/** The green "425 ₼ / sot" line under the big price, unit in the app language. */
@Composable
fun ListingCard.localizedUnitPrice(): String? = unitPriceLabel(priceUnitQ, unit, quantity, unitLabel = unit?.let { unitLabel(it) })
