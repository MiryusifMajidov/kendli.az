package az.sifte.feature.inbox.logic

/** Ready-made messages above the empty text box. */
enum class QuickReply { StillSelling, SendAddress, CallMe, IsItStillSold, WhereToSee }

/**
 * What fits the person's side of the chat; nothing while the server does not say which side that is ([isSeller] null).
 * [phoneLogin]: accounts opened with Google have no number to call.
 */
fun quickReplies(isSeller: Boolean?, phoneLogin: Boolean): List<QuickReply> = when (isSeller) {
    null -> emptyList()
    true -> listOfNotNull(QuickReply.StillSelling, QuickReply.SendAddress, QuickReply.CallMe.takeIf { phoneLogin })
    false -> listOf(QuickReply.IsItStillSold, QuickReply.WhereToSee)
}
