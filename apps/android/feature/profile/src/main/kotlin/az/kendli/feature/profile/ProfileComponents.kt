package az.kendli.feature.profile

import androidx.compose.foundation.BorderStroke
import androidx.compose.foundation.background
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.heightIn
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.automirrored.outlined.KeyboardArrowRight
import androidx.compose.material3.AlertDialog
import androidx.compose.material3.Icon
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Surface
import androidx.compose.material3.Text
import androidx.compose.material3.TextButton
import androidx.compose.runtime.Composable
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.vector.ImageVector
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.semantics.Role
import androidx.compose.ui.semantics.clearAndSetSemantics
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.semantics.role
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import az.kendli.core.designsystem.KendliColors
import az.kendli.core.model.formatAzn
import az.kendli.core.ui.Badge

/** API unit code → this module's string resource, so Russian users see "кг", "сот." and so on. */
fun profileUnitRes(code: String): Int? = when (code) {
    "sot" -> R.string.profile_unit_sot
    "ha" -> R.string.profile_unit_ha
    "kq" -> R.string.profile_unit_kq
    "ton" -> R.string.profile_unit_ton
    "eded" -> R.string.profile_unit_eded
    "yeshik" -> R.string.profile_unit_yeshik
    "kise" -> R.string.profile_unit_kise
    "bas" -> R.string.profile_unit_bas
    "saat" -> R.string.profile_unit_saat
    "gun" -> R.string.profile_unit_gun
    "ay" -> R.string.profile_unit_ay
    else -> null
}

/** The seller's own unit in the app language; an unknown code is shown as it is. */
@Composable
fun profileUnitText(code: String): String = profileUnitRes(code)?.let { stringResource(it) } ?: code

/** "425 ₼ / sot" in the listing's own unit, or null when there is no meaningful unit price (one item, "ədəd"). */
@Composable
fun profileUnitPrice(priceUnitQ: Long?, unit: String?, quantity: String?): String? {
    if (priceUnitQ == null || unit == null || !hasUnitPrice(unit, quantityOf(quantity))) return null
    return stringResource(R.string.profile_edit_preview_unit, formatAzn(priceUnitQ), profileUnitText(unit))
}

/** A white rounded card used for every block on the account screens. */
@Composable
fun ProfileCard(modifier: Modifier = Modifier, content: @Composable () -> Unit) {
    Surface(
        modifier = modifier.fillMaxWidth(),
        shape = RoundedCornerShape(18.dp),
        color = Color.White,
        border = BorderStroke(1.dp, KendliColors.Line),
    ) { Column(Modifier.padding(16.dp)) { content() } }
}

@Composable
fun SectionTitle(text: String, modifier: Modifier = Modifier) {
    Text(text, style = MaterialTheme.typography.titleLarge, modifier = modifier.padding(top = 8.dp, bottom = 8.dp))
}

/** A big number with a label under it; read out as "label: value". */
@Composable
fun StatTile(label: String, value: String, modifier: Modifier = Modifier, icon: ImageVector? = null) {
    Surface(
        modifier = modifier.clearAndSetSemantics { contentDescription = "$label: $value" },
        shape = RoundedCornerShape(16.dp),
        color = Color.White,
        border = BorderStroke(1.dp, KendliColors.Line),
    ) {
        Column(Modifier.padding(horizontal = 12.dp, vertical = 12.dp)) {
            if (icon != null) Icon(icon, contentDescription = null, tint = KendliColors.Field, modifier = Modifier.size(22.dp))
            Text(value, style = MaterialTheme.typography.titleMedium, fontSize = 22.sp, color = KendliColors.Ink)
            Text(label, style = MaterialTheme.typography.bodyLarge, fontSize = 14.sp, color = KendliColors.Muted, maxLines = 1)
        }
    }
}

/** A full-width row in a menu: icon, label, optional value text and an arrow. 56 dp tall. */
@Composable
fun MenuRow(icon: ImageVector, label: String, onClick: () -> Unit, value: String? = null, tint: Color = KendliColors.Ink) {
    Surface(onClick = onClick, color = Color.Transparent, modifier = Modifier.fillMaxWidth().semantics { role = Role.Button }) {
        Row(Modifier.heightIn(min = 56.dp).padding(horizontal = 4.dp), verticalAlignment = Alignment.CenterVertically) {
            Icon(icon, contentDescription = null, tint = tint, modifier = Modifier.size(24.dp))
            Spacer(Modifier.width(14.dp))
            Text(label, style = MaterialTheme.typography.bodyLarge, fontWeight = FontWeight.SemiBold, color = tint, modifier = Modifier.weight(1f))
            if (value != null) Text(value, style = MaterialTheme.typography.bodyLarge, color = KendliColors.Muted)
            Icon(Icons.AutoMirrored.Outlined.KeyboardArrowRight, contentDescription = null, tint = KendliColors.Muted)
        }
    }
}

/** Status of one of my listings as a colored label. */
@Composable
fun StatusBadge(status: ListingStatus) {
    val (text, bg, fg) = when (status) {
        ListingStatus.Active -> Triple(stringResource(R.string.profile_status_active), KendliColors.FieldSoft, KendliColors.FieldDark)
        ListingStatus.Pending -> Triple(stringResource(R.string.profile_status_pending), KendliColors.Wheat, KendliColors.Ink)
        ListingStatus.Rejected -> Triple(stringResource(R.string.profile_status_rejected), KendliColors.Danger, Color.White)
        ListingStatus.Sold -> Triple(stringResource(R.string.profile_status_sold), KendliColors.Ink2, Color.White)
        ListingStatus.Archived -> Triple(stringResource(R.string.profile_status_archived), KendliColors.Line, KendliColors.Ink)
    }
    Badge(text, bg, fg)
}

/** Yes/no question before something that cannot be undone easily. */
@Composable
fun ConfirmDialog(
    title: String,
    body: String,
    confirmText: String,
    onConfirm: () -> Unit,
    onDismiss: () -> Unit,
    danger: Boolean = false,
) {
    AlertDialog(
        onDismissRequest = onDismiss,
        title = { Text(title, style = MaterialTheme.typography.titleLarge) },
        text = { Text(body, style = MaterialTheme.typography.bodyLarge) },
        confirmButton = {
            TextButton(onClick = onConfirm, modifier = Modifier.heightIn(min = 48.dp)) {
                Text(confirmText, color = if (danger) KendliColors.Danger else KendliColors.Field, fontWeight = FontWeight.Bold, fontSize = 16.sp)
            }
        },
        dismissButton = {
            TextButton(onClick = onDismiss, modifier = Modifier.heightIn(min = 48.dp)) {
                Text(stringResource(R.string.profile_cancel), color = KendliColors.Ink2, fontSize = 16.sp)
            }
        },
        containerColor = Color.White,
    )
}

/** A soft colored note (info / warning) with an icon. */
@Composable
fun NoteBox(text: String, icon: ImageVector, background: Color = KendliColors.FieldSoft, tint: Color = KendliColors.FieldDark, modifier: Modifier = Modifier) {
    Row(
        modifier.fillMaxWidth().background(background, RoundedCornerShape(14.dp)).padding(14.dp),
        horizontalArrangement = Arrangement.spacedBy(10.dp),
        verticalAlignment = Alignment.Top,
    ) {
        Icon(icon, contentDescription = null, tint = tint, modifier = Modifier.size(22.dp))
        Text(text, style = MaterialTheme.typography.bodyLarge, color = KendliColors.Ink)
    }
}

/** The big price, by the shared rule (rent and services read "50 ₼ / hektar"), unit in the app language. */
@Composable
fun profileMainPrice(totalQ: Long?, unitQ: Long?, unit: String?, quantity: String?): String =
    az.kendli.core.model.priceMainLabel(totalQ, unitQ, unit, quantity, unitLabel = unit?.let { profileUnitText(it) })
        ?: stringResource(R.string.profile_price_negotiable)
