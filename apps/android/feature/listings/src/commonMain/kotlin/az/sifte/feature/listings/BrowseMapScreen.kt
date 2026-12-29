package az.sifte.feature.listings

import az.sifte.feature.listings.res.*
import androidx.compose.foundation.BorderStroke
import androidx.compose.foundation.Image
import androidx.compose.foundation.background
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.BoxWithConstraints
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.heightIn
import androidx.compose.foundation.layout.navigationBarsPadding
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.statusBarsPadding
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.automirrored.outlined.ArrowBack
import androidx.compose.material.icons.automirrored.outlined.KeyboardArrowRight
import androidx.compose.material.icons.outlined.Close
import androidx.compose.material.icons.outlined.Refresh
import androidx.compose.material3.CircularProgressIndicator
import androidx.compose.material3.Icon
import androidx.compose.material3.IconButton
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Surface
import androidx.compose.material3.Text
import androidx.compose.material3.TextButton
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.remember
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.layout.ContentScale
import org.jetbrains.compose.resources.stringResource
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import androidx.lifecycle.compose.collectAsStateWithLifecycle
import androidx.navigation.NavController
import az.sifte.core.designsystem.SifteColors
import az.sifte.core.model.Category
import az.sifte.core.ui.unitLabel
import az.sifte.core.model.formatAzn
import az.sifte.core.navigation.ListingRoute
import az.sifte.core.ui.MapPin
import az.sifte.core.ui.OsmMap
import az.sifte.core.ui.placeholderFor
import org.koin.compose.viewmodel.koinViewModel

/** All of Azerbaijan on a phone. */
private const val COUNTRY_ZOOM = 8.0

@Composable
internal fun BrowseMapScreen(nav: NavController) {
    val vm: BrowseMapViewModel = koinViewModel()
    val state by vm.state.collectAsStateWithLifecycle()
    val negotiable = stringResource(Res.string.listings_negotiable_short)
    val pins = remember(state.points, negotiable) {
        state.points.map { MapPin(it.id, it.lat, it.lng, pinPrice(it) ?: negotiable) }
    }

    RefreshWhenStale(state.loadedAt, vm::refresh)
    RefreshRequests(nav, onRequest = vm::refresh)

    Box(Modifier.fillMaxSize().background(SifteColors.Ground)) {
        BoxWithConstraints(Modifier.fillMaxSize()) {
            val camera = remember { vm.camera(constraints.maxWidth) }
            OsmMap(
                modifier = Modifier.fillMaxSize(),
                center = camera?.center,
                zoom = camera?.zoom ?: COUNTRY_ZOOM,
                pins = pins,
                onPinClick = { vm.select(it.id) },
                onBounds = vm::onBounds,
            )
        }

        Row(
            Modifier.fillMaxWidth().statusBarsPadding().padding(12.dp),
            verticalAlignment = Alignment.CenterVertically,
            horizontalArrangement = Arrangement.spacedBy(10.dp),
        ) {
            Surface(shape = CircleShape, color = Color.White, shadowElevation = 3.dp) {
                IconButton(onClick = { nav.popBackStack() }, modifier = Modifier.size(52.dp)) {
                    Icon(Icons.AutoMirrored.Outlined.ArrowBack, contentDescription = stringResource(Res.string.listings_back), tint = SifteColors.Ink)
                }
            }
            Surface(shape = RoundedCornerShape(50), color = Color.White, shadowElevation = 3.dp, modifier = Modifier.weight(1f, fill = false)) {
                Row(Modifier.padding(horizontal = 16.dp, vertical = 12.dp), verticalAlignment = Alignment.CenterVertically) {
                    Text(
                        stringResource(Res.string.listings_map_title, stringResource(state.category?.let(::categoryLabel) ?: Res.string.listings_map_all)),
                        style = MaterialTheme.typography.titleMedium, maxLines = 1, overflow = TextOverflow.Ellipsis,
                    )
                    if (state.loading) {
                        Spacer(Modifier.width(10.dp))
                        CircularProgressIndicator(color = SifteColors.Field, strokeWidth = 2.5.dp, modifier = Modifier.size(20.dp))
                    }
                }
            }
            // Pins of the area on screen, loaded again (new listings, sold ones gone).
            Surface(shape = CircleShape, color = Color.White, shadowElevation = 3.dp) {
                IconButton(onClick = vm::refresh, enabled = !state.loading, modifier = Modifier.size(52.dp)) {
                    Icon(Icons.Outlined.Refresh, contentDescription = stringResource(Res.string.listings_map_refresh), tint = SifteColors.Field)
                }
            }
        }

        Column(
            Modifier.align(Alignment.BottomCenter).fillMaxWidth().navigationBarsPadding().padding(12.dp),
            verticalArrangement = Arrangement.spacedBy(10.dp),
        ) {
            when {
                state.error != null -> Banner(stringResource(errorText(state.error!!))) {
                    TextButton(onClick = vm::retry, modifier = Modifier.heightIn(min = 48.dp)) {
                        Text(stringResource(Res.string.listings_retry), color = SifteColors.Field, fontWeight = FontWeight.Bold, fontSize = 16.sp)
                    }
                }
                state.isEmpty -> Banner(stringResource(if (state.filtered) Res.string.listings_map_empty_filtered else Res.string.listings_map_empty))
            }
            state.selected?.let { point ->
                SelectedPinCard(
                    point = point,
                    category = state.category,
                    onOpen = { nav.navigate(ListingRoute(point.id)) },
                    onClose = vm::clearSelection,
                )
            }
        }
    }
}

@Composable
private fun Banner(text: String, action: (@Composable () -> Unit)? = null) {
    Surface(shape = RoundedCornerShape(16.dp), color = Color.White, shadowElevation = 3.dp, modifier = Modifier.fillMaxWidth()) {
        Row(Modifier.padding(horizontal = 16.dp, vertical = 8.dp).heightIn(min = 48.dp), verticalAlignment = Alignment.CenterVertically) {
            Text(text, style = MaterialTheme.typography.bodyLarge, modifier = Modifier.weight(1f))
            action?.invoke()
        }
    }
}

/** Row card under the map for the tapped pin; the whole card opens the listing. */
@Composable
private fun SelectedPinCard(point: MapPoint, category: Category?, onOpen: () -> Unit, onClose: () -> Unit) {
    Surface(
        onClick = onOpen,
        shape = RoundedCornerShape(18.dp),
        color = Color.White,
        border = BorderStroke(1.dp, SifteColors.Line),
        shadowElevation = 4.dp,
        modifier = Modifier.fillMaxWidth(),
    ) {
        Row(Modifier.padding(10.dp), verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(12.dp)) {
            Image(
                painter = placeholderFor(category ?: Category.Land),
                contentDescription = null,
                contentScale = ContentScale.Crop,
                modifier = Modifier.size(76.dp).clip(RoundedCornerShape(12.dp)),
            )
            Column(Modifier.weight(1f)) {
                Text(
                    mapPointMainPrice(point, point.unit?.let { unitLabel(it) }) ?: stringResource(Res.string.listings_negotiable),
                    style = MaterialTheme.typography.titleMedium, fontSize = 19.sp,
                )
                val unit = point.unit?.let { unitLabel(it) }
                val oneUnit = point.priceTotalQ != null && point.priceTotalQ == point.priceUnitQ
                if (point.priceUnitQ != null && unit != null && point.unit != "eded" && !oneUnit) {
                    Text("${formatAzn(point.priceUnitQ)} / $unit", color = SifteColors.Field, style = MaterialTheme.typography.bodyLarge, fontSize = 16.sp, fontWeight = FontWeight.Bold)
                }
                Text(point.title, style = MaterialTheme.typography.bodyLarge, maxLines = 2, overflow = TextOverflow.Ellipsis)
                Row(verticalAlignment = Alignment.CenterVertically) {
                    Text(stringResource(Res.string.listings_open_listing), color = SifteColors.Field, fontWeight = FontWeight.Bold, fontSize = 16.sp)
                    Icon(Icons.AutoMirrored.Outlined.KeyboardArrowRight, contentDescription = null, tint = SifteColors.Field)
                }
            }
            IconButton(onClick = onClose, modifier = Modifier.size(48.dp).align(Alignment.Top)) {
                Icon(Icons.Outlined.Close, contentDescription = stringResource(Res.string.listings_close), tint = SifteColors.Muted)
            }
        }
    }
}
