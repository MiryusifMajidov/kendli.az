package az.sifte.feature.listings

import az.sifte.core.ui.WeakRef
import az.sifte.core.ui.nowMillis
import androidx.compose.foundation.layout.BoxScope
import androidx.compose.foundation.layout.BoxWithConstraints
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.ColumnScope
import androidx.compose.foundation.layout.PaddingValues
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.heightIn
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.verticalScroll
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.material3.ExperimentalMaterial3Api
import androidx.compose.material3.pulltorefresh.PullToRefreshBox
import androidx.compose.material3.pulltorefresh.PullToRefreshDefaults
import androidx.compose.material3.pulltorefresh.rememberPullToRefreshState
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.rememberUpdatedState
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.unit.dp
import androidx.lifecycle.Lifecycle
import androidx.lifecycle.compose.LocalLifecycleOwner
import androidx.lifecycle.repeatOnLifecycle
import androidx.lifecycle.viewmodel.compose.LocalViewModelStoreOwner
import androidx.navigation.NavBackStackEntry
import androidx.navigation.NavController
import androidx.navigation.NavDestination.Companion.hasRoute
import az.sifte.core.designsystem.SifteColors
import az.sifte.core.navigation.PostDoneRoute

/*
 * Keeping what is on screen fresh, the same way on every screen of this module:
 *  - pull down from the top ([SiftePullToRefresh]),
 *  - coming back to the app after a while ([RefreshWhenStale], the 2-minute rule in [isStale], Staleness.kt),
 *  - coming back from a screen that changed something ([RefreshRequests]: the post wizard, or any
 *    screen that called [NavController.requestRefreshOfPrevious]).
 */

/** Key in a back stack entry's SavedStateHandle: a timestamp that asks that screen to reload. */
const val REFRESH_KEY = "refresh"

/** Key in a back stack entry's SavedStateHandle: the last published listing this screen has shown. */
private const val POST_SEEN_KEY = "refresh_post_seen"

/** Asks the screen below this one to reload when the user goes back to it. */
fun NavController.requestRefreshOfPrevious() {
    previousBackStackEntry?.savedStateHandle?.set(REFRESH_KEY, nowMillis())
}

/** Material 3 pull to refresh with the app's green indicator. */
@OptIn(ExperimentalMaterial3Api::class)
@Composable
fun SiftePullToRefresh(
    isRefreshing: Boolean,
    onRefresh: () -> Unit,
    modifier: Modifier = Modifier,
    indicatorPadding: PaddingValues = PaddingValues(0.dp),
    content: @Composable BoxScope.() -> Unit,
) {
    val state = rememberPullToRefreshState()
    PullToRefreshBox(
        isRefreshing = isRefreshing,
        onRefresh = onRefresh,
        modifier = modifier,
        state = state,
        indicator = {
            PullToRefreshDefaults.Indicator(
                state = state,
                isRefreshing = isRefreshing,
                modifier = Modifier.align(Alignment.TopCenter).padding(indicatorPadding),
                containerColor = Color.White,
                color = SifteColors.Field,
            )
        },
        content = content,
    )
}

/**
 * Pull to refresh only works over something scrollable; this column fills the screen and scrolls,
 * so empty and error messages can be pulled too.
 */
@Composable
fun PullableColumn(
    modifier: Modifier = Modifier,
    horizontalAlignment: Alignment.Horizontal = Alignment.CenterHorizontally,
    verticalArrangement: Arrangement.Vertical = Arrangement.Center,
    content: @Composable ColumnScope.() -> Unit,
) {
    BoxWithConstraints(modifier.fillMaxSize()) {
        Column(
            Modifier.fillMaxWidth().verticalScroll(rememberScrollState()).heightIn(min = maxHeight),
            horizontalAlignment = horizontalAlignment,
            verticalArrangement = verticalArrangement,
            content = content,
        )
    }
}

/**
 * Calls [onStale] each time the screen starts again (the app comes back to the foreground, or the
 * user comes back to this screen) while the data on it, loaded at [loadedAt], is older than 2 minutes.
 */
@Composable
fun RefreshWhenStale(loadedAt: Long, onStale: () -> Unit) {
    val owner = LocalLifecycleOwner.current
    val currentLoadedAt by rememberUpdatedState(loadedAt)
    val currentOnStale by rememberUpdatedState(onStale)
    LaunchedEffect(owner) {
        owner.lifecycle.repeatOnLifecycle(Lifecycle.State.STARTED) {
            if (isStale(currentLoadedAt, nowMillis())) currentOnStale()
        }
    }
}

/** Calls [onReturn] each time the screen is resumed again: not the first time, every time after. */
@Composable
fun RefreshOnReturn(onReturn: () -> Unit) {
    val owner = LocalLifecycleOwner.current
    val currentOnReturn by rememberUpdatedState(onReturn)
    LaunchedEffect(owner) {
        var first = true
        owner.lifecycle.repeatOnLifecycle(Lifecycle.State.RESUMED) {
            if (first) first = false else currentOnReturn()
        }
    }
}

/**
 * Calls [onRequest] when another screen asked this one to reload ([requestRefreshOfPrevious]) and
 * [onPosted] when the user comes back to this screen after a listing was published in the post
 * wizard while the screen was away (from here or from any other tab). Backing out of the wizard
 * without posting changes nothing.
 */
@Composable
fun RefreshRequests(nav: NavController, onRequest: () -> Unit, onPosted: () -> Unit = onRequest) {
    val entry = (LocalLifecycleOwner.current as? NavBackStackEntry)
        ?: (LocalViewModelStoreOwner.current as? NavBackStackEntry)
        ?: return
    val currentOnRequest by rememberUpdatedState(onRequest)
    val currentOnPosted by rememberUpdatedState(onPosted)
    LaunchedEffect(entry, nav) {
        PostWatch.install(nav)
        val handle = entry.savedStateHandle
        val seen = handle.get<Long>(POST_SEEN_KEY)
        val posted = PostWatch.lastPostedAt
        if (seen == null) {
            // First time on screen: its data is fresh, only later posts count.
            handle[POST_SEEN_KEY] = posted
        } else if (posted > seen) {
            handle[POST_SEEN_KEY] = posted
            currentOnPosted()
        }
        handle.getStateFlow(REFRESH_KEY, 0L).collect { stamp ->
            if (stamp != 0L) {
                handle[REFRESH_KEY] = 0L
                currentOnRequest()
            }
        }
    }
}

/** Remembers when the post wizard last reached its "published" step, for the NavController in use. */
private object PostWatch {
    /** Weak, so a NavController of a closed screen is not kept alive. */
    private var installed: WeakRef<NavController>? = null

    /** Epoch millis of the last published listing seen in this process; 0 = none. */
    var lastPostedAt: Long = 0L
        private set

    fun install(nav: NavController) {
        if (installed?.get() === nav) return
        installed = WeakRef(nav)
        nav.addOnDestinationChangedListener { _, destination, _ ->
            if (destination.hasRoute<PostDoneRoute>()) lastPostedAt = nowMillis()
        }
    }
}
