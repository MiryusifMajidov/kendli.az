package az.kendli.feature.profile

import androidx.compose.foundation.background
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.WindowInsets
import androidx.compose.foundation.layout.consumeWindowInsets
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.heightIn
import androidx.compose.foundation.layout.imePadding
import androidx.compose.foundation.layout.navigationBars
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.text.KeyboardOptions
import androidx.compose.foundation.verticalScroll
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.outlined.Info
import androidx.compose.material.icons.outlined.Lock
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.OutlinedTextField
import androidx.compose.material3.OutlinedTextFieldDefaults
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.ui.Modifier
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.text.input.KeyboardCapitalization
import androidx.compose.ui.text.input.KeyboardType
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import androidx.lifecycle.compose.collectAsStateWithLifecycle
import androidx.navigation.NavController
import az.kendli.core.designsystem.KendliColors
import az.kendli.core.model.PriceMode
import az.kendli.core.model.formatAzn
import az.kendli.core.ui.ErrorState
import az.kendli.core.ui.KendliTopBar
import az.kendli.core.ui.LoadingState
import az.kendli.core.ui.MessageState
import az.kendli.core.ui.PrimaryButton
import az.kendli.core.ui.Segmented
import org.koin.compose.viewmodel.koinViewModel

@Composable
fun EditListingScreen(nav: NavController) {
    val vm: EditListingViewModel = koinViewModel()
    val state by vm.state.collectAsStateWithLifecycle()

    LaunchedEffect(state.saved) { if (state.saved) nav.popBackStack() }

    Column(Modifier.fillMaxSize().background(KendliColors.Ground)) {
        KendliTopBar(title = stringResource(R.string.profile_edit_title), onBack = { nav.popBackStack() })
        val original = state.original
        val form = state.form
        when {
            state.loading -> LoadingState()
            state.loadError == ProfileError.NotOwner || state.loadError == ProfileError.NotFound -> MessageState(
                title = stringResource(state.loadError!!.messageRes()),
                actionText = stringResource(R.string.profile_back),
                onAction = { nav.popBackStack() },
            )
            original == null || form == null -> ErrorState(onRetry = vm::load)
            ListingStatus.of(original.status) == ListingStatus.Archived -> MessageState(
                title = stringResource(R.string.profile_err_archived),
                actionText = stringResource(R.string.profile_back),
                onAction = { nav.popBackStack() },
            )
            else -> EditFormContent(state, form, original, vm)
        }
    }
}

@Composable
private fun EditFormContent(state: EditListingUiState, form: EditForm, original: FullListing, vm: EditListingViewModel) {
    val invalid = (state.plan as? EditPlan.Invalid).takeIf { state.triedSave }
    val unitLabel = original.unit?.let { profileUnitText(it) }
    val locked = state.textLocked
    Column(
        Modifier
            .fillMaxSize()
            .consumeWindowInsets(WindowInsets.navigationBars)
            .imePadding()
            .verticalScroll(rememberScrollState())
            .padding(horizontal = 16.dp, vertical = 8.dp),
        verticalArrangement = Arrangement.spacedBy(14.dp),
    ) {
        if (locked) {
            NoteBox(stringResource(R.string.profile_edit_sold_locked), Icons.Outlined.Lock, KendliColors.Line.copy(alpha = 0.6f), KendliColors.Ink2)
        } else if (ListingStatus.of(original.status).let { it == ListingStatus.Active || it == ListingStatus.Rejected }) {
            NoteBox(
                stringResource(R.string.profile_edit_review_warning),
                Icons.Outlined.Info,
                background = if (state.needsReview) KendliColors.Wheat.copy(alpha = 0.25f) else KendliColors.FieldSoft,
                tint = if (state.needsReview) KendliColors.Ink else KendliColors.FieldDark,
            )
        }

        // Title
        OutlinedTextField(
            value = form.title,
            onValueChange = vm::onTitle,
            enabled = !locked,
            label = { Text(stringResource(R.string.profile_edit_field_title)) },
            singleLine = true,
            isError = invalid?.title != null,
            textStyle = MaterialTheme.typography.bodyLarge.copy(fontSize = 18.sp),
            keyboardOptions = KeyboardOptions(capitalization = KeyboardCapitalization.Sentences),
            supportingText = {
                val msg = when (invalid?.title) {
                    TitleIssue.TooShort -> stringResource(R.string.profile_edit_title_short, TITLE_MIN)
                    TitleIssue.TooLong -> stringResource(R.string.profile_edit_title_long, TITLE_MAX)
                    null -> null
                }
                Text(msg ?: stringResource(R.string.profile_counter, form.title.length, TITLE_MAX), fontSize = 14.sp)
            },
            colors = fieldColors(),
            modifier = Modifier.fillMaxWidth(),
        )

        // Description
        OutlinedTextField(
            value = form.description,
            onValueChange = vm::onDescription,
            enabled = !locked,
            label = { Text(stringResource(R.string.profile_edit_field_description)) },
            minLines = 4,
            isError = invalid?.descriptionTooLong == true,
            textStyle = MaterialTheme.typography.bodyLarge,
            keyboardOptions = KeyboardOptions(capitalization = KeyboardCapitalization.Sentences),
            supportingText = { Text(stringResource(R.string.profile_counter, form.description.length, DESCRIPTION_MAX), fontSize = 14.sp) },
            colors = fieldColors(),
            modifier = Modifier.fillMaxWidth().heightIn(min = 140.dp),
        )

        // Price
        SectionTitle(stringResource(R.string.profile_edit_price))
        if (state.showUnitMode && unitLabel != null) {
            Segmented(
                options = listOf(
                    PriceMode.Total to stringResource(R.string.profile_edit_price_total),
                    PriceMode.Unit to stringResource(R.string.profile_edit_price_unit, unitLabel),
                ),
                selected = form.priceMode,
                onSelect = vm::onPriceMode,
            )
        }
        OutlinedTextField(
            value = form.priceText,
            onValueChange = vm::onPrice,
            label = {
                Text(
                    if (form.priceMode == PriceMode.Unit && unitLabel != null) stringResource(R.string.profile_edit_price_unit, unitLabel)
                    else stringResource(R.string.profile_edit_price_total),
                )
            },
            singleLine = true,
            isError = invalid?.priceInvalid == true,
            suffix = { Text("₼", fontSize = 18.sp) },
            textStyle = MaterialTheme.typography.bodyLarge.copy(fontSize = 20.sp),
            keyboardOptions = KeyboardOptions(keyboardType = KeyboardType.Decimal),
            supportingText = {
                if (invalid?.priceInvalid == true) Text(stringResource(R.string.profile_err_price), fontSize = 14.sp)
                else Text(stringResource(R.string.profile_edit_price_hint), fontSize = 14.sp)
            },
            colors = fieldColors(),
            modifier = Modifier.fillMaxWidth(),
        )
        state.quantity?.let { q ->
            if (unitLabel != null) {
                Text(
                    stringResource(R.string.profile_edit_quantity, formatQuantity(q), unitLabel),
                    style = MaterialTheme.typography.bodyLarge, color = KendliColors.Ink2,
                )
            }
        }
        state.preview?.let { p ->
            ProfileCard {
                Text(stringResource(R.string.profile_edit_preview_total, formatAzn(p.totalQ)), style = MaterialTheme.typography.titleMedium)
                if (state.showUnitMode && unitLabel != null) {
                    Text(
                        stringResource(R.string.profile_edit_preview_unit, formatAzn(p.unitQ), unitLabel),
                        style = MaterialTheme.typography.bodyLarge, color = KendliColors.Field,
                    )
                }
            }
        }

        // Deal type (land and machinery only)
        if (dealTypeEditable(original.category)) {
            SectionTitle(stringResource(R.string.profile_edit_deal))
            Segmented(
                options = listOf("sale" to stringResource(R.string.profile_edit_deal_sale), "rent" to stringResource(R.string.profile_edit_deal_rent)),
                selected = form.dealType,
                onSelect = vm::onDealType,
            )
        }

        state.saveError?.let { Text(stringResource(it.messageRes()), color = KendliColors.Danger, style = MaterialTheme.typography.bodyLarge) }
        if (state.nothingChanged) Text(stringResource(R.string.profile_edit_nothing), color = KendliColors.Ink2, style = MaterialTheme.typography.bodyLarge)

        PrimaryButton(stringResource(R.string.profile_save), onClick = vm::save, loading = state.saving)
        Spacer(Modifier.height(16.dp))
    }
}

@Composable
private fun fieldColors() = OutlinedTextFieldDefaults.colors(
    focusedBorderColor = KendliColors.Field,
    focusedLabelColor = KendliColors.Field,
    cursorColor = KendliColors.Field,
    unfocusedBorderColor = KendliColors.Line,
    focusedContainerColor = Color.White,
    unfocusedContainerColor = Color.White,
    disabledContainerColor = KendliColors.Ground,
)
