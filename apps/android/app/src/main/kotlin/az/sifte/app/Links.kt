package az.sifte.app

import android.content.Intent
import az.sifte.core.navigation.ListingRoute
import az.sifte.core.navigation.SellerRoute
import az.sifte.feature.inbox.logic.notificationTarget
import az.sifte.feature.inbox.ui.route

private const val UUID = "[0-9a-fA-F]{8}(?:-[0-9a-fA-F]{4}){3}-[0-9a-fA-F]{12}"
private val WEB_LINK = Regex("https://sifte\\.az/(elan|satici)/($UUID)/?(?:[?#].*)?")
private val ID = Regex(UUID)

/** The screen a tapped web link or notification opens; null for a plain start. Any app can send an intent, so ids are checked. */
internal fun Intent.route(): Any? =
    if (action == Intent.ACTION_VIEW) dataString?.let(::linkRoute)
    else runCatching { pushRoute(PUSH_KEYS.mapNotNull { key -> getStringExtra(key)?.let { key to it } }.toMap()) }.getOrNull()

/** https://sifte.az/elan/{id} and /satici/{id}. */
internal fun linkRoute(url: String): Any? {
    val (page, id) = WEB_LINK.matchEntire(url)?.destructured ?: return null
    return if (page == "elan") ListingRoute(id.lowercase()) else SellerRoute(id.lowercase())
}

/** The data a push carries (apps/api/src/notifications), handed over as text extras when the notification is tapped. */
internal fun pushRoute(data: Map<String, String>): Any? {
    val type = data["type"] ?: return null
    return notificationTarget(type, data.filterValues(ID::matches))?.route()
}

private val PUSH_KEYS = listOf("type", "listingId", "conversationId")
