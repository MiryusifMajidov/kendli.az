package az.sifte.core.ui

import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.aspectRatio
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.heightIn
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.layout.ContentScale
import org.jetbrains.compose.resources.painterResource
import org.jetbrains.compose.resources.stringResource
import androidx.compose.ui.graphics.painter.Painter
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import az.sifte.core.designsystem.SifteColors
import az.sifte.core.model.Category
import az.sifte.core.model.ListingCard
import coil3.compose.AsyncImage
import az.sifte.core.ui.res.*

/** Placeholder photo per category, for listings without photos. */
@Composable
fun placeholderFor(category: Category): Painter = painterResource(
    when (category) {
        Category.Land -> Res.drawable.ph_land
        Category.Machinery -> Res.drawable.ph_machinery
        Category.Market -> Res.drawable.ph_market
        Category.Service -> Res.drawable.ph_service
    },
)

/** Grid card: 4:3 photo, big price, unit price in green, two-line title, village and views. */
@Composable
fun ListingCardView(item: ListingCard, onClick: () -> Unit, modifier: Modifier = Modifier) {
    val shape = RoundedCornerShape(18.dp)
    Column(
        modifier.clip(shape).background(Color.White).border(1.dp, SifteColors.Line, shape).clickable(onClick = onClick),
    ) {
        Box(Modifier.fillMaxWidth().aspectRatio(4f / 3f).background(SifteColors.Line)) {
            AsyncImage(
                model = item.photoUrl,
                contentDescription = null,
                placeholder = placeholderFor(item.category),
                error = placeholderFor(item.category),
                fallback = placeholderFor(item.category),
                contentScale = ContentScale.Crop,
                modifier = Modifier.fillMaxWidth().aspectRatio(4f / 3f),
            )
            Row(Modifier.padding(8.dp), horizontalArrangement = Arrangement.spacedBy(6.dp)) {
                if (item.isVip) Badge("VIP", SifteColors.Wheat, SifteColors.Ink)
                if (item.dealType == "rent") Badge(stringResource(Res.string.ui_rent), SifteColors.Field)
            }
        }
        Column(Modifier.padding(horizontal = 12.dp, vertical = 10.dp)) {
            Text(
                item.localizedMainPrice() ?: stringResource(Res.string.ui_negotiable),
                style = MaterialTheme.typography.titleMedium, fontSize = 19.sp,
            )
            item.localizedUnitPrice()?.let { Text(it, color = SifteColors.Field, fontSize = 13.sp, style = MaterialTheme.typography.labelMedium) }
            Text(
                item.title, style = MaterialTheme.typography.bodyMedium, maxLines = 2, overflow = TextOverflow.Ellipsis,
                modifier = Modifier.heightIn(min = 40.dp).padding(top = 2.dp),
            )
            Row(verticalAlignment = Alignment.CenterVertically) {
                Text(item.village.orEmpty(), color = SifteColors.Muted, fontSize = 13.sp, maxLines = 1, overflow = TextOverflow.Ellipsis, modifier = Modifier.weight(1f))
                Text(stringResource(Res.string.ui_views, item.viewsCount), color = SifteColors.Muted, fontSize = 13.sp)
            }
        }
    }
}
