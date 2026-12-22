package az.sifte.feature.detail

import androidx.annotation.StringRes
import androidx.compose.runtime.Composable
import androidx.compose.ui.res.pluralStringResource
import androidx.compose.ui.res.stringResource
import az.sifte.core.model.formatAzn

/* Turns the feature's structured values into localized text. */

@StringRes
fun errorRes(error: DetailError): Int = when (error) {
    DetailError.ListingNotFound -> R.string.detail_err_listing_not_found
    DetailError.UserNotFound -> R.string.detail_err_user_not_found
    DetailError.CommentGone -> R.string.detail_err_comment_gone
    DetailError.SignInNeeded -> R.string.detail_err_sign_in
    DetailError.RateLimited -> R.string.detail_err_rate_limited
    DetailError.ContactRateLimited -> R.string.detail_err_contact_rate_limited
    DetailError.DemoListing -> R.string.detail_err_demo_listing
    DetailError.NoPhone -> R.string.detail_err_no_phone
    DetailError.TranslationUnavailable -> R.string.detail_err_translation
    DetailError.AlreadyReported -> R.string.detail_err_already_reported
    DetailError.CannotReportSelf -> R.string.detail_err_cannot_report_self
    DetailError.ListingNotActive -> R.string.detail_err_listing_not_active
    DetailError.ListingUnavailable -> R.string.detail_err_listing_unavailable
    DetailError.AccountBlocked -> R.string.detail_err_account_blocked
    DetailError.SellerUnavailable -> R.string.detail_err_seller_unavailable
    DetailError.ChatBlocked -> R.string.detail_err_chat_blocked
    DetailError.OwnListing -> R.string.detail_err_own_listing
    DetailError.Forbidden -> R.string.detail_err_forbidden
    DetailError.Invalid -> R.string.detail_err_invalid
    DetailError.Network -> R.string.detail_err_network
    DetailError.Unknown -> R.string.detail_err_unknown
}

@StringRes
fun unitRes(code: String): Int? = when (code) {
    "sot" -> R.string.detail_unit_sot
    "ha" -> R.string.detail_unit_ha
    "kq" -> R.string.detail_unit_kq
    "ton" -> R.string.detail_unit_ton
    "eded" -> R.string.detail_unit_eded
    "yeshik" -> R.string.detail_unit_yeshik
    "kise" -> R.string.detail_unit_kise
    "bas" -> R.string.detail_unit_bas
    "saat" -> R.string.detail_unit_saat
    "gun" -> R.string.detail_unit_gun
    "ay" -> R.string.detail_unit_ay
    else -> null
}

/** Unit name in the reader's language; unknown codes are shown as stored. */
@Composable
fun unitText(code: String): String = unitRes(code)?.let { stringResource(it) } ?: code

/** "425 ₼ / sot" in the seller's own unit, or null when it would add nothing. */
@Composable
fun unitPriceText(priceUnitQ: Long?, unit: String?, quantity: String?): String? {
    if (!showsUnitPrice(priceUnitQ, unit, quantity) || priceUnitQ == null || unit == null) return null
    return stringResource(R.string.detail_unit_price, formatAzn(priceUnitQ), unitText(unit))
}

@Composable
fun ageText(age: Age): String = when (age) {
    Age.JustNow -> stringResource(R.string.detail_age_just_now)
    is Age.Hours -> pluralStringResource(R.plurals.detail_age_hours, age.n, age.n)
    is Age.Days -> pluralStringResource(R.plurals.detail_age_days, age.n, age.n)
    is Age.Months -> pluralStringResource(R.plurals.detail_age_months, age.n, age.n)
    is Age.Years -> pluralStringResource(R.plurals.detail_age_years, age.n, age.n)
}

@StringRes
fun specLabelRes(label: SpecLabel): Int = when (label) {
    SpecLabel.DealType -> R.string.detail_spec_deal_type
    SpecLabel.Type -> R.string.detail_spec_type
    SpecLabel.Area -> R.string.detail_spec_area
    SpecLabel.PropertyType -> R.string.detail_spec_property_type
    SpecLabel.LandCategory -> R.string.detail_spec_land_category
    SpecLabel.Water -> R.string.detail_spec_water
    SpecLabel.Document -> R.string.detail_spec_document
    SpecLabel.Road -> R.string.detail_spec_road
    SpecLabel.Power -> R.string.detail_spec_power
    SpecLabel.Brand -> R.string.detail_spec_brand
    SpecLabel.Model -> R.string.detail_spec_model
    SpecLabel.Year -> R.string.detail_spec_year
    SpecLabel.Condition -> R.string.detail_spec_condition
    SpecLabel.EngineHours -> R.string.detail_spec_engine_hours
    SpecLabel.WithDriver -> R.string.detail_spec_with_driver
    SpecLabel.Product -> R.string.detail_spec_product
    SpecLabel.Breed -> R.string.detail_spec_breed
    SpecLabel.Age -> R.string.detail_spec_age
    SpecLabel.Sex -> R.string.detail_spec_sex
    SpecLabel.Weight -> R.string.detail_spec_weight
    SpecLabel.Vaccinated -> R.string.detail_spec_vaccinated
    SpecLabel.Quantity -> R.string.detail_spec_quantity
    SpecLabel.Wholesale -> R.string.detail_spec_wholesale
    SpecLabel.MinOrder -> R.string.detail_spec_min_order
    SpecLabel.Delivery -> R.string.detail_spec_delivery
    SpecLabel.PriceBasis -> R.string.detail_spec_price_basis
    SpecLabel.OwnEquipment -> R.string.detail_spec_own_equipment
}

@Composable
fun specValueText(value: SpecValue): String = when (value) {
    is SpecValue.Text -> value.text
    is SpecValue.Has -> stringResource(if (value.value) R.string.detail_has else R.string.detail_has_not)
    is SpecValue.YesNo -> stringResource(if (value.value) R.string.detail_yes else R.string.detail_no)
    is SpecValue.Amount -> "${value.number} ${unitText(value.unit)}"
    is SpecValue.Count -> value.number
    is SpecValue.Months -> pluralStringResource(R.plurals.detail_months, value.n, value.n)
    is SpecValue.Kilograms -> stringResource(R.string.detail_kg, value.number)
    is SpecValue.Condition -> when (value.code) {
        "new" -> stringResource(R.string.detail_cond_new)
        "used" -> stringResource(R.string.detail_cond_used)
        "repair" -> stringResource(R.string.detail_cond_repair)
        else -> value.code
    }
    is SpecValue.Sex -> when (value.code) {
        "male" -> stringResource(R.string.detail_male)
        "female" -> stringResource(R.string.detail_female)
        else -> value.code
    }
    is SpecValue.Deal -> stringResource(if (value.rent) R.string.detail_rent else R.string.detail_sale)
    is SpecValue.PerUnit -> stringResource(R.string.detail_per_unit, unitText(value.unit))
}

@StringRes
fun reasonRes(reason: ReportReason): Int = when (reason) {
    ReportReason.Fraud -> R.string.detail_reason_fraud
    ReportReason.Fake -> R.string.detail_reason_fake
    ReportReason.Sold -> R.string.detail_reason_sold
    ReportReason.WrongPrice -> R.string.detail_reason_wrong_price
    ReportReason.WrongCategory -> R.string.detail_reason_wrong_category
    ReportReason.Offensive -> R.string.detail_reason_offensive
    ReportReason.Other -> R.string.detail_reason_other
}

@StringRes
fun reasonHintRes(reason: ReportReason): Int = when (reason) {
    ReportReason.Fraud -> R.string.detail_reason_fraud_hint
    ReportReason.Fake -> R.string.detail_reason_fake_hint
    ReportReason.Sold -> R.string.detail_reason_sold_hint
    ReportReason.WrongPrice -> R.string.detail_reason_wrong_price_hint
    ReportReason.WrongCategory -> R.string.detail_reason_wrong_category_hint
    ReportReason.Offensive -> R.string.detail_reason_offensive_hint
    ReportReason.Other -> R.string.detail_reason_other_hint
}

@StringRes
fun reportTitleRes(targetType: String): Int = when (targetType) {
    "listing" -> R.string.detail_report_title_listing
    "comment" -> R.string.detail_report_title_comment
    "user" -> R.string.detail_report_title_user
    else -> R.string.detail_report_title_message
}

/** The big price, by the shared rule (rent and services read "50 ₼ / hektar"), unit in the reader's language. */
@Composable
fun mainPriceText(totalQ: Long?, unitQ: Long?, unit: String?, quantity: String?): String =
    az.sifte.core.model.priceMainLabel(totalQ, unitQ, unit, quantity, unitLabel = unit?.let { unitText(it) })
        ?: stringResource(R.string.detail_negotiable)
