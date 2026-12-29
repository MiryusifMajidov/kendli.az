package az.sifte.feature.post

import org.jetbrains.compose.resources.StringResource
import az.sifte.feature.post.res.*
import androidx.compose.foundation.background
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.ExperimentalLayoutApi
import androidx.compose.foundation.layout.FlowRow
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.heightIn
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.selection.toggleable
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.text.KeyboardOptions
import androidx.compose.foundation.relocation.BringIntoViewRequester
import androidx.compose.foundation.relocation.bringIntoViewRequester
import androidx.compose.foundation.text.KeyboardActions
import androidx.compose.runtime.DisposableEffect
import androidx.compose.runtime.remember
import androidx.compose.runtime.rememberCoroutineScope
import androidx.compose.ui.focus.FocusDirection
import androidx.compose.ui.focus.FocusRequester
import androidx.compose.ui.focus.focusRequester
import androidx.compose.ui.focus.onFocusEvent
import androidx.compose.ui.layout.onGloballyPositioned
import androidx.compose.ui.layout.positionInRoot
import androidx.compose.ui.platform.LocalFocusManager
import kotlinx.coroutines.delay
import kotlinx.coroutines.launch
import androidx.compose.material3.Icon
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.OutlinedTextField
import androidx.compose.material3.OutlinedTextFieldDefaults
import androidx.compose.material3.Switch
import androidx.compose.material3.SwitchDefaults
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.vector.ImageVector
import org.jetbrains.compose.resources.stringResource
import androidx.compose.ui.semantics.Role
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.input.ImeAction
import androidx.compose.ui.text.input.KeyboardCapitalization
import androidx.compose.ui.text.input.KeyboardType
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import az.sifte.core.designsystem.SifteColors
import az.sifte.core.ui.SifteChip

/** Bold heading above a group of fields. */
@Composable
internal fun SectionLabel(text: String, modifier: Modifier = Modifier) {
    Text(text, style = MaterialTheme.typography.titleMedium, color = SifteColors.Ink, modifier = modifier.padding(top = 8.dp, bottom = 8.dp))
}

/** Grey helper sentence. */
@Composable
internal fun HelpText(text: String, modifier: Modifier = Modifier, color: Color = SifteColors.Muted) {
    Text(text, style = MaterialTheme.typography.bodyLarge, color = color, modifier = modifier)
}

/**
 * A labelled text field with an error (red) or hint (grey) under it and an optional "12 / 60" counter.
 */
@Composable
internal fun PostTextField(
    value: String,
    onValueChange: (String) -> Unit,
    label: String,
    modifier: Modifier = Modifier,
    error: String? = null,
    hint: String? = null,
    placeholder: String? = null,
    maxLength: Int? = null,
    keyboardType: KeyboardType = KeyboardType.Text,
    singleLine: Boolean = true,
    minLines: Int = 1,
    suffix: String? = null,
) {
    val chain = LocalFocusChain.current
    val focusManager = LocalFocusManager.current
    val requester = remember { FocusRequester() }
    val relocation = remember { BringIntoViewRequester() }
    val scope = rememberCoroutineScope()
    DisposableEffect(chain, requester) { onDispose { chain?.remove(requester) } }
    OutlinedTextField(
        value = value,
        onValueChange = onValueChange,
        modifier = modifier
            .fillMaxWidth()
            .focusRequester(requester)
            .bringIntoViewRequester(relocation)
            .onGloballyPositioned { chain?.place(requester, it.positionInRoot()) }
            .onFocusEvent { focus ->
                // Wait for the keyboard to finish opening (the form shrinks), then scroll the field into view.
                if (focus.isFocused) scope.launch { delay(KEYBOARD_SETTLE_MS); relocation.bringIntoView() }
            },
        keyboardActions = KeyboardActions(
            onNext = {
                val next = chain?.next(requester)
                when {
                    next != null -> next.requestFocus()
                    !focusManager.moveFocus(FocusDirection.Down) -> focusManager.clearFocus()
                }
            },
        ),
        label = { Text(label, fontSize = 16.sp) },
        placeholder = placeholder?.let { { Text(it, color = SifteColors.Muted, fontSize = 16.sp) } },
        suffix = suffix?.let { { Text(it, fontWeight = FontWeight.Bold, color = SifteColors.Ink2) } },
        isError = error != null,
        singleLine = singleLine,
        minLines = minLines,
        textStyle = MaterialTheme.typography.bodyLarge.copy(fontSize = 17.sp),
        shape = RoundedCornerShape(14.dp),
        keyboardOptions = KeyboardOptions(
            keyboardType = keyboardType,
            capitalization = if (keyboardType == KeyboardType.Text) KeyboardCapitalization.Sentences else KeyboardCapitalization.None,
            imeAction = if (singleLine) ImeAction.Next else ImeAction.Default,
        ),
        colors = OutlinedTextFieldDefaults.colors(
            focusedBorderColor = SifteColors.Field,
            unfocusedBorderColor = SifteColors.Line,
            focusedLabelColor = SifteColors.FieldDark,
            cursorColor = SifteColors.Field,
            errorBorderColor = SifteColors.Danger,
            errorLabelColor = SifteColors.Danger,
            errorSupportingTextColor = SifteColors.Danger,
            focusedContainerColor = MaterialTheme.colorScheme.surface,
            unfocusedContainerColor = MaterialTheme.colorScheme.surface,
            errorContainerColor = MaterialTheme.colorScheme.surface,
        ),
        supportingText = if (error != null || hint != null || maxLength != null) {
            {
                Row(Modifier.fillMaxWidth(), verticalAlignment = Alignment.Top) {
                    Text(
                        error ?: hint.orEmpty(),
                        color = if (error != null) SifteColors.Danger else SifteColors.Muted,
                        fontSize = 16.sp,
                        modifier = Modifier.weight(1f),
                    )
                    if (maxLength != null) {
                        Text(
                            stringResource(Res.string.post_counter, value.length, maxLength),
                            color = if (value.length >= maxLength) SifteColors.Danger else SifteColors.Muted,
                            fontSize = 16.sp,
                            modifier = Modifier.padding(start = 8.dp),
                        )
                    }
                }
            }
        } else null,
    )
}

/** A full-width row with a switch; the whole row is the touch target. */
@Composable
internal fun SwitchRow(text: String, checked: Boolean, onChange: (Boolean) -> Unit, modifier: Modifier = Modifier) {
    Row(
        modifier
            .fillMaxWidth()
            .heightIn(min = 56.dp)
            .toggleable(value = checked, role = Role.Switch, onValueChange = onChange)
            .padding(vertical = 4.dp),
        verticalAlignment = Alignment.CenterVertically,
    ) {
        Text(text, style = MaterialTheme.typography.bodyLarge, fontWeight = FontWeight.SemiBold, color = SifteColors.Ink, modifier = Modifier.weight(1f))
        Switch(
            checked = checked,
            onCheckedChange = null,
            colors = SwitchDefaults.colors(checkedTrackColor = SifteColors.Field, checkedThumbColor = MaterialTheme.colorScheme.surface),
        )
    }
}

/** Single- or multi-choice chips that wrap onto several lines. */
@OptIn(ExperimentalLayoutApi::class)
@Composable
internal fun <T> ChipFlow(options: List<Pair<T, String>>, isSelected: (T) -> Boolean, onClick: (T) -> Unit, modifier: Modifier = Modifier) {
    FlowRow(modifier.fillMaxWidth(), horizontalArrangement = Arrangement.spacedBy(8.dp), verticalArrangement = Arrangement.spacedBy(8.dp)) {
        options.forEach { (value, label) -> SifteChip(label, isSelected(value), { onClick(value) }) }
    }
}

/** A soft green note with an icon, e.g. the photo tip or the live price line. */
@Composable
internal fun NoteCard(text: String, icon: ImageVector, modifier: Modifier = Modifier, strong: Boolean = false) {
    Row(
        modifier.fillMaxWidth().background(SifteColors.FieldSoft, RoundedCornerShape(14.dp)).padding(horizontal = 14.dp, vertical = 12.dp),
        verticalAlignment = Alignment.CenterVertically,
    ) {
        Icon(icon, contentDescription = null, tint = SifteColors.FieldDark, modifier = Modifier.size(24.dp))
        Spacer(Modifier.size(10.dp))
        Text(
            text,
            style = MaterialTheme.typography.bodyLarge,
            fontWeight = if (strong) FontWeight.ExtraBold else FontWeight.SemiBold,
            fontSize = if (strong) 18.sp else 16.sp,
            color = SifteColors.FieldDark,
        )
    }
}

/** Red sentence under a group that has no single text field (type chips, district). */
@Composable
internal fun InlineError(text: String, modifier: Modifier = Modifier) {
    Text(text, color = SifteColors.Danger, fontSize = 16.sp, modifier = modifier.padding(top = 4.dp))
}

@Composable
internal fun FieldGap() = Spacer(Modifier.size(12.dp))

/** The message under a field. Required-but-empty fields stay quiet; the bottom bar lists them instead. */
@Composable
internal fun fieldErrorText(field: PostField, error: FieldError?, currentYear: Int): String? = when (error) {
    null, FieldError.Required -> null
    FieldError.TooShort -> stringResource(Res.string.post_err_too_short, minLengthOf(field))
    FieldError.TooLong -> stringResource(Res.string.post_err_too_long, maxLengthOf(field))
    FieldError.Invalid -> stringResource(
        when (field) {
            PostField.Quantity -> Res.string.post_err_quantity_invalid
            PostField.Price -> Res.string.post_err_price_invalid
            else -> Res.string.post_err_number
        },
    )
    FieldError.TooManyDecimals -> stringResource(Res.string.post_err_decimals)
    FieldError.TooBig -> stringResource(Res.string.post_err_too_big)
    FieldError.OutOfRange -> if (field == PostField.Year) stringResource(Res.string.post_err_year, PostLimits.YEAR_MIN, currentYear + 1)
        else stringResource(Res.string.post_err_number)
    FieldError.PriceTooSmall -> stringResource(Res.string.post_err_price_small)
}

private fun minLengthOf(field: PostField): Int = when (field) {
    PostField.OtherText -> PostLimits.OTHER_TEXT_MIN
    else -> PostLimits.TITLE_MIN
}

private fun maxLengthOf(field: PostField): Int = when (field) {
    PostField.OtherText -> PostLimits.OTHER_TEXT_MAX
    PostField.Description -> PostLimits.DESCRIPTION_MAX
    PostField.ProductName -> PostLimits.PRODUCT_NAME_MAX
    PostField.MinOrder -> PostLimits.MIN_ORDER_MAX
    PostField.Breed -> PostLimits.BREED_MAX
    PostField.Brand -> PostLimits.BRAND_MAX
    PostField.Model -> PostLimits.MODEL_MAX
    PostField.Village -> PostLimits.VILLAGE_MAX
    else -> PostLimits.TITLE_MAX
}

/** Short field names for the "Doldurun: …" line. */
internal fun PostField.labelRes(): StringResource = when (this) {
    PostField.Type -> Res.string.post_field_type
    PostField.OtherText -> Res.string.post_field_other
    PostField.Title -> Res.string.post_field_title
    PostField.Description -> Res.string.post_field_description
    PostField.Quantity -> Res.string.post_field_quantity
    PostField.Price -> Res.string.post_field_price
    PostField.ProductName -> Res.string.post_field_product
    PostField.MinOrder -> Res.string.post_field_min_order
    PostField.Breed -> Res.string.post_field_breed
    PostField.AgeMonths -> Res.string.post_field_age
    PostField.WeightKg -> Res.string.post_field_weight
    PostField.Brand -> Res.string.post_field_brand
    PostField.Model -> Res.string.post_field_model
    PostField.Year -> Res.string.post_field_year
    PostField.EngineHours -> Res.string.post_field_hours
    PostField.District -> Res.string.post_field_district
    PostField.Village -> Res.string.post_field_village
}

/** Azerbaijani/Russian label of a unit, as the seller sees it. */
internal fun PostUnit.labelRes(): StringResource = when (this) {
    PostUnit.Sot -> Res.string.post_unit_sot
    PostUnit.Ha -> Res.string.post_unit_ha
    PostUnit.Kq -> Res.string.post_unit_kq
    PostUnit.Ton -> Res.string.post_unit_ton
    PostUnit.Eded -> Res.string.post_unit_eded
    PostUnit.Yeshik -> Res.string.post_unit_yeshik
    PostUnit.Kise -> Res.string.post_unit_kise
    PostUnit.Bas -> Res.string.post_unit_bas
    PostUnit.Saat -> Res.string.post_unit_saat
    PostUnit.Gun -> Res.string.post_unit_gun
    PostUnit.Ay -> Res.string.post_unit_ay
}

/** Roughly the soft keyboard's open animation; scrolling earlier would aim at the old, taller viewport. */
private const val KEYBOARD_SETTLE_MS = 350L
