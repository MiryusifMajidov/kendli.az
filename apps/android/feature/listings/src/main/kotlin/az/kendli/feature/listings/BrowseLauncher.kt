package az.kendli.feature.listings

import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.flow.asStateFlow

/**
 * Hands a saved search to the right browse tab. The tab routes carry no arguments, so the saved
 * screen leaves the filters here and the tab's view model picks them up (once) when it sees them.
 */
class BrowseLauncher {
    private val _pending = MutableStateFlow<BrowseFilters?>(null)
    val pending: StateFlow<BrowseFilters?> = _pending.asStateFlow()

    fun open(filters: BrowseFilters) { _pending.value = filters }

    /** Returns the pending filters if they belong to [tab], and forgets them. */
    fun take(tab: BrowseTab): BrowseFilters? {
        val current = _pending.value ?: return null
        if (tabFor(current.category) != tab) return null
        return if (_pending.compareAndSet(current, null)) current else null
    }
}
