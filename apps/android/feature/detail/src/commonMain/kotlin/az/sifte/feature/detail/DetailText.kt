package az.sifte.feature.detail

import org.jetbrains.compose.resources.StringResource
import az.sifte.feature.detail.res.*
import androidx.compose.runtime.Composable
import org.jetbrains.compose.resources.pluralStringResource
import org.jetbrains.compose.resources.stringResource
import az.sifte.core.model.formatAzn

/* Turns the feature's structured values into localized text. */

fun errorRes(error: DetailError): StringResource = when (error) {
    DetailError.ListingNotFound -> Res.string.detail_err_listing_not_found
    DetailError.UserNotFound -> Res.string.detail_err_user_not_found
    DetailError.CommentGone -> Res.string.detail_err_comment_gone
    DetailError.SignInNeeded -> Res.string.detail_err_sign_in
    DetailError.RateLimited -> Res.string.detail_err_rate_limited
    DetailError.ContactRateLimited -> Res.string.detail_err_contact_rate_limited
    DetailError.ReportRateLimited -> Res.string.detail_err_report_rate_limited
    DetailError.ConversationRateLimited -> Res.string.detail_err_conversation_rate_limited
    DetailError.DemoListing -> Res.string.detail_err_demo_listing
    DetailError.NoPhone -> Res.string.detail_err_no_phone
    DetailError.TranslationUnavailable -> Res.string.detail_err_translation
    DetailError.AlreadyReported -> Res.string.detail_err_already_reported
    DetailError.CannotReportSelf -> Res.string.detail_err_cannot_report_self
    DetailError.ListingNotActive -> Res.string.detail_err_listing_not_active
    DetailError.ListingUnavailable -> Res.string.detail_err_listing_unavailable
    DetailError.AccountBlocked -> Res.string.detail_err_account_blocked
    DetailError.SellerUnavailable -> Res.string.detail_err_seller_unavailable
    DetailError.ChatBlocked -> Res.string.detail_err_chat_blocked
    DetailError.OwnListing -> Res.string.detail_err_own_listing
    DetailError.Forbidden -> Res.string.detail_err_forbidden
    DetailError.Invalid -> Res.string.detail_err_invalid
    DetailError.Network -> Res.string.detail_err_network
    DetailError.Unknown -> Res.string.detail_err_unknown
}

fun unitRes(code: String): StringResource? = when (code) {
    "sot" -> Res.string.detail_unit_sot
    "ha" -> Res.string.detail_unit_ha
    "kq" -> Res.string.detail_unit_kq
    "ton" -> Res.string.detail_unit_ton
    "eded" -> Res.string.detail_unit_eded
    "yeshik" -> Res.string.detail_unit_yeshik
    "kise" -> Res.string.detail_unit_kise
    "bas" -> Res.string.detail_unit_bas
    "saat" -> Res.string.detail_unit_saat
    "gun" -> Res.string.detail_unit_gun
    "ay" -> Res.string.detail_unit_ay
    else -> null
}

/** Unit name in the reader's language; unknown codes are shown as stored. */
@Composable
fun unitText(code: String): String = unitRes(code)?.let { stringResource(it) } ?: code

/** "425 ₼ / sot" in the seller's own unit, or null when it would add nothing. */
@Composable
fun unitPriceText(priceUnitQ: Long?, unit: String?, quantity: String?): String? {
    if (!showsUnitPrice(priceUnitQ, unit, quantity) || priceUnitQ == null || unit == null) return null
    return stringResource(Res.string.detail_unit_price, formatAzn(priceUnitQ), unitText(unit))
}

@Composable
fun ageText(age: Age): String = when (age) {
    Age.JustNow -> stringResource(Res.string.detail_age_just_now)
    is Age.Hours -> pluralStringResource(Res.plurals.detail_age_hours, age.n, age.n)
    is Age.Days -> pluralStringResource(Res.plurals.detail_age_days, age.n, age.n)
    is Age.Months -> pluralStringResource(Res.plurals.detail_age_months, age.n, age.n)
    is Age.Years -> pluralStringResource(Res.plurals.detail_age_years, age.n, age.n)
}

fun specLabelRes(label: SpecLabel): StringResource = when (label) {
    SpecLabel.DealType -> Res.string.detail_spec_deal_type
    SpecLabel.Type -> Res.string.detail_spec_type
    SpecLabel.Area -> Res.string.detail_spec_area
    SpecLabel.PropertyType -> Res.string.detail_spec_property_type
    SpecLabel.LandCategory -> Res.string.detail_spec_land_category
    SpecLabel.Water -> Res.string.detail_spec_water
    SpecLabel.Document -> Res.string.detail_spec_document
    SpecLabel.Road -> Res.string.detail_spec_road
    SpecLabel.Power -> Res.string.detail_spec_power
    SpecLabel.Brand -> Res.string.detail_spec_brand
    SpecLabel.Model -> Res.string.detail_spec_model
    SpecLabel.Year -> Res.string.detail_spec_year
    SpecLabel.Condition -> Res.string.detail_spec_condition
    SpecLabel.EngineHours -> Res.string.detail_spec_engine_hours
    SpecLabel.WithDriver -> Res.string.detail_spec_with_driver
    SpecLabel.Product -> Res.string.detail_spec_product
    SpecLabel.Breed -> Res.string.detail_spec_breed
    SpecLabel.Age -> Res.string.detail_spec_age
    SpecLabel.Sex -> Res.string.detail_spec_sex
    SpecLabel.Weight -> Res.string.detail_spec_weight
    SpecLabel.Vaccinated -> Res.string.detail_spec_vaccinated
    SpecLabel.Quantity -> Res.string.detail_spec_quantity
    SpecLabel.Wholesale -> Res.string.detail_spec_wholesale
    SpecLabel.MinOrder -> Res.string.detail_spec_min_order
    SpecLabel.Delivery -> Res.string.detail_spec_delivery
    SpecLabel.PriceBasis -> Res.string.detail_spec_price_basis
    SpecLabel.OwnEquipment -> Res.string.detail_spec_own_equipment
}

@Composable
fun specValueText(value: SpecValue): String = when (value) {
    is SpecValue.Text -> value.text
    is SpecValue.Has -> stringResource(if (value.value) Res.string.detail_has else Res.string.detail_has_not)
    is SpecValue.YesNo -> stringResource(if (value.value) Res.string.detail_yes else Res.string.detail_no)
    is SpecValue.Amount -> "${value.number} ${unitText(value.unit)}"
    is SpecValue.Count -> value.number
    is SpecValue.Months -> pluralStringResource(Res.plurals.detail_months, value.n, value.n)
    is SpecValue.Kilograms -> stringResource(Res.string.detail_kg, value.number)
    is SpecValue.Condition -> when (value.code) {
        "new" -> stringResource(Res.string.detail_cond_new)
        "used" -> stringResource(Res.string.detail_cond_used)
        "repair" -> stringResource(Res.string.detail_cond_repair)
        else -> value.code
    }
    is SpecValue.Sex -> when (value.code) {
        "male" -> stringResource(Res.string.detail_male)
        "female" -> stringResource(Res.string.detail_female)
        else -> value.code
    }
    is SpecValue.Deal -> stringResource(if (value.rent) Res.string.detail_rent else Res.string.detail_sale)
    is SpecValue.PerUnit -> stringResource(Res.string.detail_per_unit, unitText(value.unit))
}

fun reasonRes(reason: ReportReason): StringResource = when (reason) {
    ReportReason.Fraud -> Res.string.detail_reason_fraud
    ReportReason.Fake -> Res.string.detail_reason_fake
    ReportReason.Sold -> Res.string.detail_reason_sold
    ReportReason.WrongPrice -> Res.string.detail_reason_wrong_price
    ReportReason.WrongCategory -> Res.string.detail_reason_wrong_category
    ReportReason.Offensive -> Res.string.detail_reason_offensive
    ReportReason.Other -> Res.string.detail_reason_other
}

fun reasonHintRes(reason: ReportReason): StringResource = when (reason) {
    ReportReason.Fraud -> Res.string.detail_reason_fraud_hint
    ReportReason.Fake -> Res.string.detail_reason_fake_hint
    ReportReason.Sold -> Res.string.detail_reason_sold_hint
    ReportReason.WrongPrice -> Res.string.detail_reason_wrong_price_hint
    ReportReason.WrongCategory -> Res.string.detail_reason_wrong_category_hint
    ReportReason.Offensive -> Res.string.detail_reason_offensive_hint
    ReportReason.Other -> Res.string.detail_reason_other_hint
}

fun reportTitleRes(targetType: String): StringResource = when (targetType) {
    "listing" -> Res.string.detail_report_title_listing
    "comment" -> Res.string.detail_report_title_comment
    "user" -> Res.string.detail_report_title_user
    else -> Res.string.detail_report_title_message
}

/** The big price, by the shared rule (rent and services read "50 ₼ / hektar"), unit in the reader's language. */
@Composable
fun mainPriceText(totalQ: Long?, unitQ: Long?, unit: String?, quantity: String?): String =
    az.sifte.core.model.priceMainLabel(totalQ, unitQ, unit, quantity, unitLabel = unit?.let { unitText(it) })
        ?: stringResource(Res.string.detail_negotiable)
