package az.kendli.feature.detail

import az.kendli.feature.detail.data.Comment
import az.kendli.feature.detail.data.Engagement

/* Small pure state changes used by the view models; kept here so unit tests can cover them. */

/** Counts after the viewer likes or unlikes. Repeating the current state changes nothing. */
fun Engagement.withLike(on: Boolean): Engagement =
    if (on == likedByMe) this else copy(likedByMe = on, likes = (likes + if (on) 1 else -1).coerceAtLeast(0))

fun Engagement.withSave(on: Boolean): Engagement =
    if (on == savedByMe) this else copy(savedByMe = on, saves = (saves + if (on) 1 else -1).coerceAtLeast(0))

/** Appends the next page of comments, skipping any the list already has. */
fun mergeComments(current: List<Comment>, next: List<Comment>): List<Comment> {
    val seen = current.mapTo(HashSet()) { it.id }
    return current + next.filter { seen.add(it.id) }
}

/** The author may delete their own comment; the listing owner may delete any comment on it. */
fun canDeleteComment(viewerId: String?, comment: Comment, viewerOwnsListing: Boolean): Boolean {
    if (viewerId == null) return false
    return viewerOwnsListing || (comment.author.id != null && comment.author.id == viewerId)
}

/** A comment can be reported by anyone signed in, except its own author. */
fun canReportComment(viewerId: String?, comment: Comment): Boolean =
    !comment.author.deleted && (viewerId == null || comment.author.id != viewerId)

const val COMMENT_MAX = 500
const val REPORT_NOTE_MAX = 500

/** Comment text the API accepts: 1..500 characters after trimming. */
fun commentIsSendable(draft: String): Boolean = draft.trim().length in 1..COMMENT_MAX

/** Report reasons, exactly as the /reports API names them. */
enum class ReportReason(val api: String) {
    Fraud("fraud"),
    Fake("fake"),
    Sold("sold"),
    WrongPrice("wrong_price"),
    WrongCategory("wrong_category"),
    Offensive("offensive"),
    Other("other"),
}

/** The reasons that make sense for each kind of target; the API accepts all of them for any target. */
fun reasonsFor(targetType: String): List<ReportReason> = when (targetType) {
    "listing" -> ReportReason.entries
    "user" -> listOf(ReportReason.Fraud, ReportReason.Fake, ReportReason.Offensive, ReportReason.Other)
    else -> listOf(ReportReason.Fraud, ReportReason.Offensive, ReportReason.Other)
}

enum class ReportProblem { NoReason, NoteTooLong }

/** Null when the report can be sent. */
fun validateReport(reason: ReportReason?, note: String): ReportProblem? = when {
    reason == null -> ReportProblem.NoReason
    note.trim().length > REPORT_NOTE_MAX -> ReportProblem.NoteTooLong
    else -> null
}

/** The note as the API wants it: trimmed, and left out when empty. */
fun reportNoteOrNull(note: String): String? = note.trim().takeIf { it.isNotEmpty() }
