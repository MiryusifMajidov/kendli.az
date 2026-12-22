package az.sifte.feature.profile

import az.sifte.core.model.PriceMode
import az.sifte.core.model.derivePrice
import java.text.SimpleDateFormat
import java.util.Locale
import java.util.TimeZone

/** Pure helpers for the profile feature, kept free of Android so they are unit-tested on the JVM. */

/** Listing statuses as /me/listings names them; the four chips show all but archived. */
enum class ListingStatus(val api: String) {
    Active("active"), Pending("pending"), Rejected("rejected"), Sold("sold"), Archived("archived");

    companion object {
        val Chips = listOf(Active, Pending, Rejected, Sold)
        fun of(api: String): ListingStatus = entries.firstOrNull { it.api == api } ?: Pending
    }
}

/** Only an approved listing can be marked sold or promoted (the API refuses the rest). */
fun canMarkSold(status: ListingStatus) = status == ListingStatus.Active
fun canPromote(status: ListingStatus) = status == ListingStatus.Active
fun canEdit(status: ListingStatus) = status != ListingStatus.Archived

/** "+994501234567" → "+994 50 *** ** 67": the owner recognises it, a shoulder-surfer learns nothing. */
fun maskPhone(phone: String): String {
    val digits = phone.filter { it.isDigit() }
    if (digits.startsWith("994") && digits.length == 12) {
        return "+994 ${digits.substring(3, 5)} *** ** ${digits.takeLast(2)}"
    }
    if (digits.length < 4) return "*".repeat(digits.length)
    return "*".repeat(digits.length - 2) + digits.takeLast(2)
}

/** What the owner recognises the account by: the masked phone, else the Google address; null when there is neither. */
fun accountContact(me: Me): String? =
    me.phone?.takeIf { it.isNotBlank() }?.let(::maskPhone) ?: me.email?.takeIf { it.isNotBlank() }

/**
 * "1 200" → 120000, "12,5" → 1250, "0.55" → 55. Spaces are grouping; comma or dot is the decimal mark.
 * Returns null for anything that is not a positive amount with at most 2 decimals.
 */
fun parseManatToQ(input: String): Long? {
    val clean = input.replace(" ", "").replace(' '.toString(), "").replace(',', '.')
    if (clean.isEmpty() || clean.count { it == '.' } > 1 || !clean.all { it.isDigit() || it == '.' }) return null
    val whole = clean.substringBefore('.')
    val fraction = if (clean.contains('.')) clean.substringAfter('.') else ""
    if (fraction.length > 2 || whole.length > 10) return null
    val q = (whole.ifEmpty { "0" }.toLong() * 100) + fraction.padEnd(2, '0').ifEmpty { "00" }.toLong()
    return q.takeIf { it > 0 }
}

/** 125000 → "1250", 1250 → "12,50": a value the user can edit and [parseManatToQ] reads back. */
fun formatQForInput(q: Long): String {
    val manat = q / 100
    val qepik = q % 100
    return if (qepik == 0L) manat.toString() else "$manat,${qepik.toString().padStart(2, '0')}"
}

/** The API sends quantity as a numeric string ("12.000"). */
fun quantityOf(raw: String?): Double? = raw?.toDoubleOrNull()?.takeIf { it > 0.0 }

/** "12.000" → "12", "0.500" → "0,5". */
fun formatQuantity(q: Double): String {
    val asLong = q.toLong()
    if (q == asLong.toDouble()) return asLong.toString()
    return q.toBigDecimal().stripTrailingZeros().toPlainString().replace('.', ',')
}

const val TITLE_MIN = 3
const val TITLE_MAX = 60
const val DESCRIPTION_MAX = 1000

enum class TitleIssue { TooShort, TooLong }

fun titleIssue(title: String): TitleIssue? {
    val t = title.trim()
    return when {
        t.length < TITLE_MIN -> TitleIssue.TooShort
        t.length > TITLE_MAX -> TitleIssue.TooLong
        else -> null
    }
}

/** Renting is offered for land and machinery only; produce and services are always "sale". */
fun dealTypeEditable(category: az.sifte.core.model.Category) =
    category == az.sifte.core.model.Category.Land || category == az.sifte.core.model.Category.Machinery

/** Whether a price can be split into a unit price: one item or the "ədəd" unit has no meaningful unit price. */
fun hasUnitPrice(unit: String?, quantity: Double?): Boolean =
    unit != null && unit != "eded" && quantity != null && quantity != 1.0

/** What the user typed on the edit screen. */
data class EditForm(
    val title: String,
    val description: String,
    val priceText: String,
    val priceMode: PriceMode,
    val dealType: String,
)

/** The starting form for a listing: the price is shown as the total. */
fun initialForm(l: FullListing): EditForm = EditForm(
    title = l.title,
    description = l.description,
    priceText = l.priceTotalQ?.let { formatQForInput(it) } ?: "",
    priceMode = PriceMode.Total,
    dealType = l.dealType,
)

sealed interface EditPlan {
    data object NothingChanged : EditPlan
    data class Invalid(val title: TitleIssue?, val descriptionTooLong: Boolean, val priceInvalid: Boolean) : EditPlan
    data class Send(val body: EditListingBody) : EditPlan
}

/** Turns the form into a PATCH body with only the fields that changed (price fields go together, as the API asks). */
fun planEdit(original: FullListing, form: EditForm): EditPlan {
    val title = form.title.trim()
    val description = form.description.trim()
    val tIssue = titleIssue(title)
    val descTooLong = description.length > DESCRIPTION_MAX
    val quantity = quantityOf(original.quantity) ?: 1.0
    val amountQ = if (form.priceText.isBlank()) null else parseManatToQ(form.priceText)
    val priceInvalid = form.priceText.isNotBlank() && (amountQ == null || derivePrice(form.priceMode, amountQ, quantity) == null)
    if (tIssue != null || descTooLong || priceInvalid) return EditPlan.Invalid(tIssue, descTooLong, priceInvalid)

    val derived = amountQ?.let { derivePrice(form.priceMode, it, quantity) }
    val priceChanged = derived != null && derived.totalQ != original.priceTotalQ
    val body = EditListingBody(
        title = title.takeIf { it != original.title },
        description = description.takeIf { it != original.description },
        priceMode = if (priceChanged) (if (form.priceMode == PriceMode.Unit) "unit" else "total") else null,
        amountQ = if (priceChanged) amountQ else null,
        quantity = if (priceChanged) quantity else null,
        dealType = form.dealType.takeIf { it != original.dealType && dealTypeEditable(original.category) },
    )
    return if (body == EditListingBody()) EditPlan.NothingChanged else EditPlan.Send(body)
}

/** Heights of the 7-day bars as 0..1 of the tallest day; all zero when nothing happened. */
fun barFractions(values: List<Int>): List<Float> {
    val max = values.maxOrNull() ?: 0
    if (max <= 0) return values.map { 0f }
    return values.map { it.coerceAtLeast(0).toFloat() / max }
}

/** "2026-12-14" → "14.12". */
fun dayLabel(day: String): String =
    if (day.length >= 10 && day[4] == '-' && day[7] == '-') "${day.substring(8, 10)}.${day.substring(5, 7)}" else day

/** VIP is running when vip_until (ISO-8601 UTC, e.g. "2026-12-20T10:00:00.000Z") is in the future. */
fun isVipActive(vipUntil: String?, nowMs: Long): Boolean {
    if (vipUntil.isNullOrBlank() || vipUntil.length < 19) return false
    val fmt = SimpleDateFormat("yyyy-MM-dd'T'HH:mm:ss", Locale.US).apply { timeZone = TimeZone.getTimeZone("UTC") }
    val at = runCatching { fmt.parse(vipUntil.substring(0, 19))?.time }.getOrNull() ?: return false
    return at > nowMs
}

/** The test payment provider answers with its own confirm path instead of a bank checkout page. */
fun isTestCheckout(checkoutUrl: String): Boolean = checkoutUrl.contains("/payments/test/")

/** Largest power of two that keeps the decoded image's longer side at or above [maxSide]. */
fun sampleSizeFor(width: Int, height: Int, maxSide: Int): Int {
    var sample = 1
    val longer = maxOf(width, height)
    if (longer <= 0 || maxSide <= 0) return 1
    while (longer / (sample * 2) >= maxSide) sample *= 2
    return sample
}

/** Account confirmed: always true once signed in, with Google or by SMS code (the API still calls it phoneVerified). */
fun accountConditionMet(s: VerificationStatus): Boolean = s.eligibility.phoneVerified

/** 30 days on the platform AND no upheld report: both must hold, as GET /me/verification reports them. */
fun trustConditionMet(s: VerificationStatus): Boolean = s.eligibility.accountAgeOk && s.eligibility.noUpheldReports

/** The ID was checked by a moderator. */
fun idConditionMet(s: VerificationStatus): Boolean = s.verifiedLevel >= 2

/** How many of the three steps to the verified badge are done: account, 30 days without upheld reports, ID checked. */
fun conditionsMet(s: VerificationStatus): Int =
    listOf(accountConditionMet(s), trustConditionMet(s), idConditionMet(s)).count { it }

enum class VerifyPhase { Approved, Pending, Rejected, Form }

fun verifyPhase(s: VerificationStatus): VerifyPhase = when {
    s.verifiedLevel >= 2 -> VerifyPhase.Approved
    s.latest?.status == "pending" -> VerifyPhase.Pending
    s.latest?.status == "rejected" && s.latest.reason != "account_deleted" -> VerifyPhase.Rejected
    else -> VerifyPhase.Form
}

/** All conditions met: the ID upload may be sent. */
fun canSubmitVerification(e: Eligibility): Boolean = e.phoneVerified && e.accountAgeOk && e.noUpheldReports

/** In-app text sizes (Ayarlar → Yazı ölçüsü). */
enum class TextSize(val scale: Float) {
    Normal(1.0f), Large(1.15f), Huge(1.3f);

    companion object {
        fun closestTo(scale: Float): TextSize = entries.minBy { kotlin.math.abs(it.scale - scale) }
    }
}

/** The notification types users can switch off, in the order the settings screen lists them. */
val NotificationTypes = listOf(
    "message", "comment", "listing_approved", "listing_rejected", "listing_moved",
    "price_dropped", "saved_search", "promotion_expiring", "payment_succeeded", "verification",
)

/** The types worth a switch: without promotions there is no VIP to run out and nothing to pay. */
fun notificationTypes(promotions: Boolean): List<String> =
    if (promotions) NotificationTypes else NotificationTypes - setOf("promotion_expiring", "payment_succeeded")

/** Applies a toggle optimistically; the server's answer replaces it afterwards. */
fun togglePref(prefs: Map<String, Boolean>, type: String, enabled: Boolean): Map<String, Boolean> = prefs + (type to enabled)
