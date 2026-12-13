package az.kendli.feature.listings

import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.PaddingValues
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.aspectRatio
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.heightIn
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.lazy.grid.GridCells
import androidx.compose.foundation.lazy.grid.GridItemSpan
import androidx.compose.foundation.lazy.grid.LazyVerticalGrid
import androidx.compose.foundation.lazy.grid.items
import androidx.compose.foundation.lazy.grid.rememberLazyGridState
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.rounded.KeyboardArrowUp
import androidx.compose.material3.Button
import androidx.compose.material3.CircularProgressIndicator
import androidx.compose.material3.FloatingActionButton
import androidx.compose.material3.Icon
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.derivedStateOf
import androidx.compose.runtime.getValue
import androidx.compose.runtime.remember
import androidx.compose.runtime.rememberCoroutineScope
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.res.painterResource
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.dp
import androidx.lifecycle.compose.collectAsStateWithLifecycle
import androidx.lifecycle.viewmodel.compose.viewModel
import az.kendli.core.designsystem.KendliColors
import az.kendli.core.model.Category
import az.kendli.core.model.ListingCard
import az.kendli.core.model.formatAzn
import az.kendli.core.network.KendliApi
import kotlinx.coroutines.launch

@Composable
fun ListingsRoute(api: KendliApi, category: Category?, title: String, modifier: Modifier = Modifier) {
    val vm: ListingsViewModel = viewModel(key = "listings-$category") { ListingsViewModel(api, category) }
    val state by vm.state.collectAsStateWithLifecycle()
    ListingsScreen(state, title, onRetry = vm::refresh, onLoadMore = vm::loadMore, modifier = modifier)
}

@Composable
fun ListingsScreen(state: ListingsUiState, title: String, onRetry: () -> Unit, onLoadMore: () -> Unit, modifier: Modifier = Modifier) {
    val grid = rememberLazyGridState()
    val scope = rememberCoroutineScope()
    val showTop by remember { derivedStateOf { grid.firstVisibleItemIndex > 4 } }
    val nearEnd by remember { derivedStateOf { grid.layoutInfo.visibleItemsInfo.lastOrNull()?.index ?: 0 >= grid.layoutInfo.totalItemsCount - 4 } }
    LaunchedEffect(nearEnd, state.items.size) { if (nearEnd && state.items.isNotEmpty()) onLoadMore() }

    Box(modifier.fillMaxSize().background(MaterialTheme.colorScheme.background)) {
        when {
            state.loading -> CircularProgressIndicator(Modifier.align(Alignment.Center))
            state.error -> Column(Modifier.align(Alignment.Center).padding(24.dp), horizontalAlignment = Alignment.CenterHorizontally) {
                Text("Elanları yükləmək olmadı", style = MaterialTheme.typography.titleLarge)
                Spacer(Modifier.size(12.dp))
                Button(onClick = onRetry, modifier = Modifier.heightIn(min = 52.dp)) { Text("Yenidən yoxla") }
            }
            else -> LazyVerticalGrid(
                state = grid,
                columns = GridCells.Fixed(2),
                contentPadding = PaddingValues(16.dp),
                horizontalArrangement = Arrangement.spacedBy(12.dp),
                verticalArrangement = Arrangement.spacedBy(12.dp),
            ) {
                item(span = { GridItemSpan(2) }) { Text(title, style = MaterialTheme.typography.headlineMedium) }
                if (state.items.isEmpty()) item(span = { GridItemSpan(2) }) {
                    Text("Bu bölmədə hələ elan yoxdur.", color = MaterialTheme.colorScheme.onSurfaceVariant)
                }
                items(state.items, key = { it.id }) { ListingCardItem(it) }
            }
        }
        if (showTop) FloatingActionButton(
            onClick = { scope.launch { grid.animateScrollToItem(0) } },
            containerColor = KendliColors.Ink,
            modifier = Modifier.align(Alignment.BottomEnd).padding(16.dp),
        ) { Icon(Icons.Rounded.KeyboardArrowUp, contentDescription = "Yuxarı qalx", tint = androidx.compose.ui.graphics.Color.White) }
    }
}

@Composable
private fun ListingCardItem(item: ListingCard) {
    Column(
        Modifier.clip(RoundedCornerShape(18.dp)).background(MaterialTheme.colorScheme.surface)
            .border(1.dp, KendliColors.Line, RoundedCornerShape(18.dp)),
    ) {
        Box(Modifier.fillMaxWidth().aspectRatio(4f / 3f).background(KendliColors.Line)) {
            androidx.compose.foundation.Image(
                painter = painterResource(placeholderFor(item.category)),
                contentDescription = null,
                contentScale = androidx.compose.ui.layout.ContentScale.Crop,
                modifier = Modifier.fillMaxSize(),
            )
            if (item.isVip) Text(
                "VIP", style = MaterialTheme.typography.labelSmall, color = KendliColors.Ink,
                modifier = Modifier.padding(8.dp).clip(RoundedCornerShape(6.dp)).background(KendliColors.Wheat).padding(horizontal = 7.dp, vertical = 2.dp),
            )
        }
        Column(Modifier.padding(start = 12.dp, end = 12.dp, top = 10.dp, bottom = 12.dp)) {
            Text(item.priceTotalQ?.let(::formatAzn) ?: "Razılaşma ilə", style = MaterialTheme.typography.titleMedium)
            item.unitPriceLabel?.let { Text(it, style = MaterialTheme.typography.labelMedium, color = KendliColors.Field) }
            // Always two lines tall so neighbouring cards stay level (see the title-length rule).
            Text(item.title, style = MaterialTheme.typography.bodyMedium, maxLines = 2, minLines = 2, overflow = TextOverflow.Ellipsis)
            Row {
                Text(item.village.orEmpty(), style = MaterialTheme.typography.labelMedium, color = KendliColors.Muted, modifier = Modifier.weight(1f))
                Text("${item.viewsCount} baxış", style = MaterialTheme.typography.labelMedium, color = KendliColors.Muted)
            }
        }
    }
}

private fun placeholderFor(c: Category) = when (c) {
    Category.Land -> R.drawable.ph_land
    Category.Machinery -> R.drawable.ph_machinery
    Category.Market -> R.drawable.ph_market
    Category.Service -> R.drawable.ph_service
}
