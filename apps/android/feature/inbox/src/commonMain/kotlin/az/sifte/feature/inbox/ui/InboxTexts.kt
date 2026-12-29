package az.sifte.feature.inbox.ui

import org.jetbrains.compose.resources.StringResource
import az.sifte.feature.inbox.logic.QuickReply
import az.sifte.feature.inbox.res.*
import androidx.compose.runtime.Composable
import org.jetbrains.compose.resources.stringArrayResource
import org.jetbrains.compose.resources.stringResource
import az.sifte.feature.inbox.logic.DayLabel
import az.sifte.feature.inbox.logic.InboxError
import az.sifte.feature.inbox.logic.ListTime
import az.sifte.feature.inbox.logic.LocalDay

fun InboxError.messageRes(): StringResource = when (this) {
    InboxError.Network -> Res.string.inbox_err_network
    InboxError.ConversationNotFound -> Res.string.inbox_err_not_found
    InboxError.Blocked -> Res.string.inbox_err_blocked
    InboxError.UserUnavailable -> Res.string.inbox_err_user_unavailable
    InboxError.AccountBlocked -> Res.string.inbox_err_account_blocked
    InboxError.TooFast -> Res.string.inbox_err_too_fast
    InboxError.ContactLimit -> Res.string.inbox_err_contact_limit
    InboxError.DemoListing -> Res.string.inbox_err_demo_listing
    InboxError.NoPhone -> Res.string.inbox_err_no_phone
    InboxError.ListingGone -> Res.string.inbox_err_listing_gone
    InboxError.VoiceTooLong -> Res.string.inbox_err_voice_too_long
    InboxError.VoiceUnsupported -> Res.string.inbox_err_voice_unsupported
    InboxError.UploadLimit -> Res.string.inbox_err_upload_limit
    InboxError.SignedOut -> Res.string.inbox_err_signed_out
    InboxError.Generic -> Res.string.inbox_err_generic
}

fun QuickReply.textRes(): StringResource = when (this) {
    QuickReply.StillSelling -> Res.string.inbox_quick_still_selling
    QuickReply.SendAddress -> Res.string.inbox_quick_send_address
    QuickReply.CallMe -> Res.string.inbox_quick_call_me
    QuickReply.IsItStillSold -> Res.string.inbox_quick_is_it_sold
    QuickReply.WhereToSee -> Res.string.inbox_quick_where_to_see
}

@Composable
fun dateText(day: LocalDay, showYear: Boolean): String {
    val month = stringArrayResource(Res.array.inbox_months).getOrElse(day.month - 1) { "" }
    return if (showYear) stringResource(Res.string.inbox_date_year, day.day, month, day.year)
    else stringResource(Res.string.inbox_date, day.day, month)
}

@Composable
fun ListTime.text(): String = when (this) {
    is ListTime.Clock -> text
    ListTime.Yesterday -> stringResource(Res.string.inbox_yesterday_short)
    is ListTime.Date -> dateText(day, showYear)
}

@Composable
fun DayLabel.text(): String = when (this) {
    DayLabel.Today -> stringResource(Res.string.inbox_today)
    DayLabel.Yesterday -> stringResource(Res.string.inbox_yesterday)
    is DayLabel.Date -> dateText(day, showYear)
}

/** The other person's name, or a neutral word for deleted / unnamed accounts. */
@Composable
fun personName(name: String?, deleted: Boolean): String = when {
    deleted -> stringResource(Res.string.inbox_deleted_user)
    name.isNullOrBlank() -> stringResource(Res.string.inbox_user)
    else -> name
}
