package az.sifte.feature.listings

import org.jetbrains.compose.resources.getString
import az.sifte.feature.listings.res.*
import androidx.compose.foundation.BorderStroke
import androidx.compose.foundation.background
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.PaddingValues
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.navigationBarsPadding
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.items
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.outlined.BookmarkBorder
import androidx.compose.material.icons.outlined.Delete
import androidx.compose.material3.AlertDialog
import androidx.compose.material3.CircularProgressIndicator
import androidx.compose.material3.Icon
import androidx.compose.material3.IconButton
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.SnackbarHost
import androidx.compose.material3.SnackbarHostState
import androidx.compose.material3.Surface
import androidx.compose.material3.Text
import androidx.compose.material3.TextButton
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.rememberCoroutineScope
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.graphics.Color
import org.jetbrains.compose.resources.stringResource
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import androidx.lifecycle.compose.collectAsStateWithLifecycle
import androidx.navigation.NavController
import androidx.navigation.NavGraph.Companion.findStartDestination
import az.sifte.core.designsystem.SifteColors
import az.sifte.core.navigation.LandMachineryRoute
import az.sifte.core.navigation.MarketRoute
import az.sifte.core.navigation.ServicesRoute
import az.sifte.core.ui.ErrorState
import az.sifte.core.ui.SifteTopBar
import az.sifte.core.ui.LoadingState
import az.sifte.core.ui.MessageState
import az.sifte.core.ui.RequireSignIn
import az.sifte.core.ui.SecondaryButton
import kotlinx.coroutines.launch
import org.koin.compose.viewmodel.koinViewModel

@Composable
internal fun SavedSearchesScreen(nav: NavController) {
    Column(Modifier.fillMaxSize().background(SifteColors.Ground)) {
        SifteTopBar(title = stringResource(Res.string.listings_saved_title), onBack = { nav.popBackStack() })
        RequireSignIn(nav, stringResource(Res.string.listings_saved_signin)) {
            SavedSearchesContent(nav)
        }
    }
}

@Composable
private fun SavedSearchesContent(nav: NavController) {
    val vm: SavedSearchesViewModel = koinViewModel()
    val state by vm.state.collectAsStateWithLifecycle()
    val snackbar = remember { SnackbarHostState() }
    val scope = rememberCoroutineScope()
    var confirmDelete by remember { mutableStateOf<SavedSearch?>(null) }

    LaunchedEffect(state.notice) {
        val error = state.notice ?: return@LaunchedEffect
        vm.noticeShown()
        scope.launch { snackbar.showSnackbar(getString(errorText(error))) }
    }

    RefreshWhenStale(state.loadedAt, vm::refreshQuietly)

    Box(Modifier.fillMaxSize()) {
        SiftePullToRefresh(
            isRefreshing = state.status == LoadStatus.Refreshing,
            onRefresh = vm::load,
            modifier = Modifier.fillMaxSize(),
        ) {
            when {
                state.status == LoadStatus.Loading -> LoadingState()
                state.status == LoadStatus.Error -> PullableColumn { ErrorState(onRetry = vm::load) }
                state.items.isEmpty() -> PullableColumn {
                    MessageState(
                        title = stringResource(Res.string.listings_saved_empty_title),
                        body = stringResource(Res.string.listings_saved_empty_body),
                        icon = Icons.Outlined.BookmarkBorder,
                    )
                }
                else -> LazyColumn(
                    contentPadding = PaddingValues(start = 16.dp, end = 16.dp, top = 4.dp, bottom = 24.dp),
                    verticalArrangement = Arrangement.spacedBy(10.dp),
                    modifier = Modifier.fillMaxSize().navigationBarsPadding(),
                ) {
                    items(state.items, key = { it.id }) { item ->
                        SavedSearchRow(
                            item = item,
                            deleting = state.deletingId == item.id,
                            onOpen = {
                                when (vm.open(item)) {
                                    BrowseTab.LandMachinery -> nav.openTab(LandMachineryRoute)
                                    BrowseTab.Market -> nav.openTab(MarketRoute)
                                    BrowseTab.Services -> nav.openTab(ServicesRoute)
                                }
                            },
                            onDelete = { confirmDelete = item },
                        )
                    }
                }
            }
        }
        SnackbarHost(snackbar, Modifier.align(Alignment.BottomCenter).navigationBarsPadding().padding(16.dp))
    }

    confirmDelete?.let { item ->
        AlertDialog(
            onDismissRequest = { confirmDelete = null },
            containerColor = Color.White,
            title = { Text(stringResource(Res.string.listings_saved_delete_title)) },
            text = { Text(stringResource(Res.string.listings_saved_delete_body, item.label), style = MaterialTheme.typography.bodyLarge) },
            confirmButton = {
                TextButton(onClick = { vm.delete(item.id); confirmDelete = null }) {
                    Text(stringResource(Res.string.listings_delete), color = SifteColors.Danger, fontWeight = FontWeight.Bold, fontSize = 16.sp)
                }
            },
            dismissButton = {
                TextButton(onClick = { confirmDelete = null }) {
                    Text(stringResource(Res.string.listings_cancel), color = SifteColors.Ink2, fontSize = 16.sp)
                }
            },
        )
    }
}

@Composable
private fun SavedSearchRow(item: SavedSearch, deleting: Boolean, onOpen: () -> Unit, onDelete: () -> Unit) {
    val filters = remember(item.query) { BrowseFilters.fromSavedQuery(item.query) }
    Surface(
        onClick = onOpen,
        shape = RoundedCornerShape(18.dp),
        color = Color.White,
        border = BorderStroke(1.dp, SifteColors.Line),
        modifier = Modifier.fillMaxWidth(),
    ) {
        Column(Modifier.padding(start = 16.dp, end = 8.dp, top = 12.dp, bottom = 12.dp)) {
            Row(verticalAlignment = Alignment.CenterVertically) {
                Column(Modifier.weight(1f)) {
                    Text(item.label, style = MaterialTheme.typography.titleMedium, maxLines = 2, overflow = TextOverflow.Ellipsis)
                    Text(stringResource(categoryLabel(filters.category)), style = MaterialTheme.typography.bodyLarge, color = SifteColors.Muted)
                }
                if (deleting) {
                    Box(Modifier.size(48.dp), contentAlignment = Alignment.Center) {
                        CircularProgressIndicator(color = SifteColors.Field, strokeWidth = 2.5.dp, modifier = Modifier.size(22.dp))
                    }
                } else {
                    IconButton(onClick = onDelete, modifier = Modifier.size(48.dp)) {
                        Icon(Icons.Outlined.Delete, contentDescription = stringResource(Res.string.listings_saved_delete_cd, item.label), tint = SifteColors.Muted)
                    }
                }
            }
            SecondaryButton(
                text = stringResource(Res.string.listings_saved_open_search),
                onClick = onOpen,
                modifier = Modifier.padding(top = 10.dp, end = 8.dp).fillMaxWidth(),
            )
        }
    }
}

/** Same switch as the bottom bar, so each tab keeps its own back stack. */
internal fun <T : Any> NavController.openTab(route: T) {
    navigate(route) {
        popUpTo(graph.findStartDestination().id) { saveState = true }
        launchSingleTop = true
        restoreState = true
    }
}
