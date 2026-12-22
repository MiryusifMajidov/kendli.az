package az.sifte.feature.inbox.ui

import androidx.annotation.StringRes
import androidx.compose.runtime.Composable
import androidx.compose.ui.res.stringArrayResource
import androidx.compose.ui.res.stringResource
import az.sifte.feature.inbox.R
import az.sifte.feature.inbox.logic.DayLabel
import az.sifte.feature.inbox.logic.InboxError
import az.sifte.feature.inbox.logic.ListTime
import az.sifte.feature.inbox.logic.LocalDay

@StringRes
fun InboxError.messageRes(): Int = when (this) {
    InboxError.Network -> R.string.inbox_err_network
    InboxError.ConversationNotFound -> R.string.inbox_err_not_found
    InboxError.Blocked -> R.string.inbox_err_blocked
    InboxError.UserUnavailable -> R.string.inbox_err_user_unavailable
    InboxError.AccountBlocked -> R.string.inbox_err_account_blocked
    InboxError.TooFast -> R.string.inbox_err_too_fast
    InboxError.ContactLimit -> R.string.inbox_err_contact_limit
    InboxError.DemoListing -> R.string.inbox_err_demo_listing
    InboxError.NoPhone -> R.string.inbox_err_no_phone
    InboxError.ListingGone -> R.string.inbox_err_listing_gone
    InboxError.VoiceTooLong -> R.string.inbox_err_voice_too_long
    InboxError.VoiceUnsupported -> R.string.inbox_err_voice_unsupported
    InboxError.UploadLimit -> R.string.inbox_err_upload_limit
    InboxError.SignedOut -> R.string.inbox_err_signed_out
    InboxError.Generic -> R.string.inbox_err_generic
}

@Composable
fun dateText(day: LocalDay, showYear: Boolean): String {
    val month = stringArrayResource(R.array.inbox_months).getOrElse(day.month - 1) { "" }
    return if (showYear) stringResource(R.string.inbox_date_year, day.day, month, day.year)
    else stringResource(R.string.inbox_date, day.day, month)
}

@Composable
fun ListTime.text(): String = when (this) {
    is ListTime.Clock -> text
    ListTime.Yesterday -> stringResource(R.string.inbox_yesterday_short)
    is ListTime.Date -> dateText(day, showYear)
}

@Composable
fun DayLabel.text(): String = when (this) {
    DayLabel.Today -> stringResource(R.string.inbox_today)
    DayLabel.Yesterday -> stringResource(R.string.inbox_yesterday)
    is DayLabel.Date -> dateText(day, showYear)
}

/** The other person's name, or a neutral word for deleted / unnamed accounts. */
@Composable
fun personName(name: String?, deleted: Boolean): String = when {
    deleted -> stringResource(R.string.inbox_deleted_user)
    name.isNullOrBlank() -> stringResource(R.string.inbox_user)
    else -> name
}
