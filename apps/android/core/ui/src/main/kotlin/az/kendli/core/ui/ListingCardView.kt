package az.kendli.core.ui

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
import androidx.compose.ui.res.painterResource
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import az.kendli.core.designsystem.KendliColors
import az.kendli.core.model.Category
import az.kendli.core.model.ListingCard
import az.kendli.core.model.formatAzn
import coil3.compose.AsyncImage

/** Placeholder photo per category, for listings without photos. */
fun placeholderFor(category: Category): Int = when (category) {
    Category.Land -> R.drawable.ph_land
    Category.Machinery -> R.drawable.ph_machinery
    Category.Market -> R.drawable.ph_market
    Category.Service -> R.drawable.ph_service
}

/** Grid card: 4:3 photo, big price, unit price in green, two-line title, village and views. */
@Composable
fun ListingCardView(item: ListingCard, onClick: () -> Unit, modifier: Modifier = Modifier) {
    val shape = RoundedCornerShape(18.dp)
    Column(
        modifier.clip(shape).background(Color.White).border(1.dp, KendliColors.Line, shape).clickable(onClick = onClick),
    ) {
        Box(Modifier.fillMaxWidth().aspectRatio(4f / 3f).background(KendliColors.Line)) {
            AsyncImage(
                model = item.photoUrl,
                contentDescription = null,
                placeholder = painterResource(placeholderFor(item.category)),
                error = painterResource(placeholderFor(item.category)),
                fallback = painterResource(placeholderFor(item.category)),
                contentScale = ContentScale.Crop,
                modifier = Modifier.fillMaxWidth().aspectRatio(4f / 3f),
            )
            Row(Modifier.padding(8.dp), horizontalArrangement = Arrangement.spacedBy(6.dp)) {
                if (item.isVip) Badge("VIP", KendliColors.Wheat, KendliColors.Ink)
                if (item.dealType == "rent") Badge(stringResource(R.string.ui_rent), KendliColors.Field)
            }
        }
        Column(Modifier.padding(horizontal = 12.dp, vertical = 10.dp)) {
            Text(
                item.priceTotalQ?.let { formatAzn(it) } ?: stringResource(R.string.ui_negotiable),
                style = MaterialTheme.typography.titleMedium, fontSize = 19.sp,
            )
            item.unitPriceLabel?.let { Text(it, color = KendliColors.Field, fontSize = 13.sp, style = MaterialTheme.typography.labelMedium) }
            Text(
                item.title, style = MaterialTheme.typography.bodyMedium, maxLines = 2, overflow = TextOverflow.Ellipsis,
                modifier = Modifier.heightIn(min = 40.dp).padding(top = 2.dp),
            )
            Row(verticalAlignment = Alignment.CenterVertically) {
                Text(item.village.orEmpty(), color = KendliColors.Muted, fontSize = 13.sp, maxLines = 1, overflow = TextOverflow.Ellipsis, modifier = Modifier.weight(1f))
                Text(stringResource(R.string.ui_views, item.viewsCount), color = KendliColors.Muted, fontSize = 13.sp)
            }
        }
    }
}
