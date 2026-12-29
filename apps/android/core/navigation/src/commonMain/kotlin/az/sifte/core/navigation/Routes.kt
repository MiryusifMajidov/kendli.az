package az.sifte.core.navigation

import kotlinx.serialization.Serializable

/*
 * Every destination of the app, in one place, so features can open each other's screens without
 * depending on each other. Each feature module registers its own routes in the NavHost through a
 * `NavGraphBuilder.xxxGraph(nav)` function; the app module wires them together.
 */

// Bottom tabs
@Serializable data object FeedRoute
@Serializable data object LandMachineryRoute
@Serializable data object MarketRoute
@Serializable data object ServicesRoute
@Serializable data object ProfileRoute

// Browse (feature:listings)
/**
 * [category]: land | machinery | market | service, or null for everything.
 * [filters]: the other search parameters of the list it was opened from, as a JSON object; null for none.
 */
@Serializable data class BrowseMapRoute(val category: String? = null, val filters: String? = null)
@Serializable data object SavedSearchesRoute

// Listing detail (feature:detail)
@Serializable data class ListingRoute(val id: String)
@Serializable data class SellerRoute(val userId: String)
/** [targetType]: listing | comment | user | message (as the /reports API names them). */
@Serializable data class ReportRoute(val targetType: String, val targetId: String)

// Sign in (feature:auth). After success the login screen pops itself, returning to where the user was.
@Serializable data object LoginRoute

// Posting (feature:post)
@Serializable data object PostRoute
@Serializable data class PostDoneRoute(val listingId: String)

// Inbox (feature:inbox)
/** [tab]: messages | notifications */
@Serializable data class InboxRoute(val tab: String = "messages")
@Serializable data class ChatRoute(val conversationId: String)

// Account (feature:profile)
@Serializable data class MyListingStatsRoute(val listingId: String)
@Serializable data class EditListingRoute(val listingId: String)
@Serializable data class PromoteRoute(val listingId: String)
@Serializable data object SettingsRoute
@Serializable data object VerifyRoute
/** [kind]: saves | likes */
@Serializable data class SavedListingsRoute(val kind: String = "saves")

// Search across every category (opened from the feed's search icon and the headers)
@Serializable data class SearchRoute(val query: String = "")
