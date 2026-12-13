package az.kendli.feature.post

import androidx.compose.foundation.BorderStroke
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.verticalScroll
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.outlined.Agriculture
import androidx.compose.material.icons.outlined.Handyman
import androidx.compose.material.icons.outlined.Landscape
import androidx.compose.material.icons.outlined.ShoppingBasket
import androidx.compose.material3.Icon
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Surface
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.graphics.vector.ImageVector
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.semantics.Role
import androidx.compose.ui.semantics.role
import androidx.compose.ui.semantics.selected
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import az.kendli.core.designsystem.KendliColors
import az.kendli.core.ui.Segmented

private data class CategoryTile(val category: PostCategory, val label: Int, val icon: ImageVector)

private val tiles = listOf(
    CategoryTile(PostCategory.Land, R.string.post_cat_land, Icons.Outlined.Landscape),
    CategoryTile(PostCategory.Machinery, R.string.post_cat_machinery, Icons.Outlined.Agriculture),
    CategoryTile(PostCategory.Market, R.string.post_cat_market, Icons.Outlined.ShoppingBasket),
    CategoryTile(PostCategory.Service, R.string.post_cat_service, Icons.Outlined.Handyman),
)

/** Step 1: what are you posting, and (for land and machinery) selling or renting out. */
@Composable
internal fun StepCategory(state: PostUiState, vm: PostViewModel) {
    val draft = state.draft
    Column(Modifier.fillMaxSize().verticalScroll(rememberScrollState()).padding(16.dp)) {
        Text(stringResource(R.string.post_cat_question), style = MaterialTheme.typography.titleLarge, color = KendliColors.Ink)
        Spacer(Modifier.size(16.dp))
        tiles.chunked(2).forEach { row ->
            Row(Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.spacedBy(12.dp)) {
                row.forEach { tile ->
                    CategoryCard(
                        label = stringResource(tile.label),
                        icon = tile.icon,
                        selected = draft.category == tile.category,
                        onClick = { vm.selectCategory(tile.category) },
                        modifier = Modifier.weight(1f),
                    )
                }
            }
            Spacer(Modifier.size(12.dp))
        }
        if (draft.dealTypeApplies) {
            Spacer(Modifier.size(8.dp))
            SectionLabel(stringResource(R.string.post_deal_question))
            Segmented(
                options = listOf(DealType.Sale to stringResource(R.string.post_deal_sale), DealType.Rent to stringResource(R.string.post_deal_rent)),
                selected = draft.dealType,
                onSelect = vm::selectDealType,
            )
        }
    }
}

@Composable
private fun CategoryCard(label: String, icon: ImageVector, selected: Boolean, onClick: () -> Unit, modifier: Modifier = Modifier) {
    Surface(
        onClick = onClick,
        modifier = modifier.height(140.dp).semantics { this.selected = selected; role = Role.RadioButton },
        shape = RoundedCornerShape(20.dp),
        color = if (selected) KendliColors.FieldSoft else MaterialTheme.colorScheme.surface,
        border = BorderStroke(if (selected) 2.5.dp else 1.5.dp, if (selected) KendliColors.Field else KendliColors.Line),
    ) {
        Column(Modifier.fillMaxSize().padding(12.dp), horizontalAlignment = Alignment.CenterHorizontally, verticalArrangement = Arrangement.Center) {
            Icon(icon, contentDescription = null, tint = if (selected) KendliColors.FieldDark else KendliColors.Ink2, modifier = Modifier.size(44.dp))
            Spacer(Modifier.size(10.dp))
            Text(
                label,
                fontSize = 17.sp,
                style = MaterialTheme.typography.titleMedium,
                color = if (selected) KendliColors.FieldDark else KendliColors.Ink,
                textAlign = TextAlign.Center,
            )
        }
    }
}
