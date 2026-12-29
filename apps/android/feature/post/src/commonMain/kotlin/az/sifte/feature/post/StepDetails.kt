package az.sifte.feature.post

import org.jetbrains.compose.resources.StringResource
import az.sifte.feature.post.res.*
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.heightIn
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.verticalScroll
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.outlined.Calculate
import androidx.compose.material.icons.outlined.Call
import androidx.compose.material3.CircularProgressIndicator
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import org.jetbrains.compose.resources.stringResource
import androidx.compose.ui.text.input.KeyboardType
import androidx.compose.ui.unit.dp
import az.sifte.core.designsystem.SifteColors
import az.sifte.core.model.PriceMode
import az.sifte.core.model.formatAzn
import az.sifte.core.ui.SecondaryButton
import az.sifte.core.ui.Segmented

/** Step 3: the form of the chosen category, then the price with a live calculation. */
@Composable
internal fun StepDetails(state: PostUiState, vm: PostViewModel) {
    val draft = state.draft
    val errors = state.detailErrors

    Column(Modifier.fillMaxSize().verticalScroll(rememberScrollState()).padding(16.dp)) {
        if (draft.category == PostCategory.Market) {
            Segmented(
                options = listOf(MarketKind.Product to stringResource(Res.string.post_market_product), MarketKind.Animal to stringResource(Res.string.post_market_animal)),
                selected = draft.marketKind,
                onSelect = vm::setMarketKind,
            )
            FieldGap()
        }

        if (PostValidation.usesTypes(draft)) TypeSection(state, vm, fieldErrorText(PostField.OtherText, errors[PostField.OtherText], state.currentYear))

        PostTextField(
            value = draft.title,
            onValueChange = vm::setTitle,
            label = stringResource(Res.string.post_title_label),
            placeholder = stringResource(titleExample(draft)),
            hint = stringResource(Res.string.post_title_hint),
            error = fieldErrorText(PostField.Title, errors[PostField.Title], state.currentYear),
            maxLength = PostLimits.TITLE_MAX,
        )
        FieldGap()

        when (draft.category) {
            PostCategory.Land -> LandFields(state, vm)
            PostCategory.Market -> if (draft.marketKind == MarketKind.Product) ProductFields(state, vm) else AnimalFields(state, vm)
            PostCategory.Machinery -> MachineryFields(state, vm)
            PostCategory.Service -> ServiceFields(state, vm)
            null -> Unit
        }

        PriceSection(state, vm)
        FieldGap()

        PostTextField(
            value = draft.description,
            onValueChange = vm::setDescription,
            label = stringResource(Res.string.post_description_label),
            placeholder = stringResource(Res.string.post_description_placeholder),
            error = fieldErrorText(PostField.Description, errors[PostField.Description], state.currentYear),
            maxLength = PostLimits.DESCRIPTION_MAX,
            singleLine = false,
            minLines = 4,
        )
        Spacer(Modifier.size(24.dp))
    }
}

private fun titleExample(draft: PostDraft): StringResource = when (draft.category) {
    PostCategory.Land -> Res.string.post_title_example_land
    PostCategory.Machinery -> Res.string.post_title_example_machinery
    PostCategory.Market -> if (draft.marketKind == MarketKind.Animal) Res.string.post_title_example_animal else Res.string.post_title_example_product
    PostCategory.Service, null -> Res.string.post_title_example_service
}

@Composable
private fun TypeSection(state: PostUiState, vm: PostViewModel, otherError: String?) {
    val draft = state.draft
    SectionLabel(stringResource(if (draft.category == PostCategory.Market) Res.string.post_type_animal else Res.string.post_type_label))
    when (val types = state.types) {
        is Remote.Ready -> {
            val list = state.typesForForm
            ChipFlow(
                options = list.map { it.id to it.name(state.lang) },
                isSelected = { it == draft.typeId },
                onClick = vm::selectType,
            )
            val selected = list.firstOrNull { it.id == draft.typeId }
            if (selected?.isOther == true) {
                FieldGap()
                PostTextField(
                    value = draft.otherText,
                    onValueChange = vm::setOtherText,
                    label = stringResource(Res.string.post_other_label),
                    error = otherError,
                    maxLength = PostLimits.OTHER_TEXT_MAX,
                )
            }
        }
        is Remote.Failed -> {
            InlineError(stringResource(types.error.message))
            Spacer(Modifier.size(8.dp))
            SecondaryButton(stringResource(Res.string.post_retry), onClick = vm::loadTypes)
        }
        Remote.Loading, Remote.Idle -> Box(Modifier.fillMaxWidth().heightIn(min = 56.dp), contentAlignment = Alignment.CenterStart) {
            CircularProgressIndicator(color = SifteColors.Field, modifier = Modifier.size(28.dp))
        }
    }
    FieldGap()
}

@Composable
private fun LandFields(state: PostUiState, vm: PostViewModel) {
    val draft = state.draft
    SectionLabel(stringResource(Res.string.post_land_area))
    Row(verticalAlignment = Alignment.Top, horizontalArrangement = Arrangement.spacedBy(12.dp)) {
        Box(Modifier.weight(1f)) {
            PostTextField(
                value = draft.quantityText,
                onValueChange = vm::setQuantity,
                label = stringResource(Res.string.post_land_area_label),
                placeholder = "20",
                error = fieldErrorText(PostField.Quantity, state.detailErrors[PostField.Quantity], state.currentYear),
                keyboardType = KeyboardType.Decimal,
            )
        }
        Box(Modifier.weight(1f).padding(top = 6.dp)) {
            Segmented(
                options = PostUnits.land.map { it to stringResource(it.labelRes()) },
                selected = draft.effectiveUnit,
                onSelect = vm::setUnit,
            )
        }
    }
    FieldGap()
    SectionLabel(stringResource(Res.string.post_land_features))
    ChipFlow(
        options = listOf(
            LandFeature.Water to stringResource(Res.string.post_land_water),
            LandFeature.Document to stringResource(Res.string.post_land_document),
            LandFeature.Road to stringResource(Res.string.post_land_road),
            LandFeature.Power to stringResource(Res.string.post_land_power),
        ),
        isSelected = { it in draft.landFeatures },
        onClick = vm::toggleLandFeature,
    )
    FieldGap()
}

@Composable
private fun ProductFields(state: PostUiState, vm: PostViewModel) {
    val draft = state.draft
    val errors = state.detailErrors
    PostTextField(
        value = draft.productName,
        onValueChange = vm::setProductName,
        label = stringResource(Res.string.post_product_name),
        placeholder = stringResource(Res.string.post_product_name_example),
        error = fieldErrorText(PostField.ProductName, errors[PostField.ProductName], state.currentYear),
    )
    FieldGap()
    SectionLabel(stringResource(Res.string.post_product_quantity))
    PostTextField(
        value = draft.quantityText,
        onValueChange = vm::setQuantity,
        label = stringResource(Res.string.post_product_quantity_label),
        placeholder = "500",
        error = fieldErrorText(PostField.Quantity, errors[PostField.Quantity], state.currentYear),
        keyboardType = KeyboardType.Decimal,
        suffix = stringResource(draft.effectiveUnit.labelRes()),
    )
    Spacer(Modifier.size(8.dp))
    ChipFlow(
        options = PostUnits.product.map { it to stringResource(it.labelRes()) },
        isSelected = { it == draft.effectiveUnit },
        onClick = vm::setUnit,
    )
    FieldGap()
    SectionLabel(stringResource(Res.string.post_product_sale_kind))
    Segmented(
        options = listOf(true to stringResource(Res.string.post_product_wholesale), false to stringResource(Res.string.post_product_retail)),
        selected = draft.wholesale,
        onSelect = vm::setWholesale,
    )
    FieldGap()
    PostTextField(
        value = draft.minOrder,
        onValueChange = vm::setMinOrder,
        label = stringResource(Res.string.post_product_min_order),
        placeholder = stringResource(Res.string.post_product_min_order_example),
        error = fieldErrorText(PostField.MinOrder, errors[PostField.MinOrder], state.currentYear),
    )
    SwitchRow(stringResource(Res.string.post_product_delivery), draft.delivery, vm::setDelivery)
    FieldGap()
}

@Composable
private fun AnimalFields(state: PostUiState, vm: PostViewModel) {
    val draft = state.draft
    val errors = state.detailErrors
    PostTextField(
        value = draft.quantityText,
        onValueChange = vm::setAnimalCount,
        label = stringResource(Res.string.post_animal_count),
        placeholder = "1",
        error = fieldErrorText(PostField.Quantity, errors[PostField.Quantity], state.currentYear),
        keyboardType = KeyboardType.Number,
        suffix = stringResource(Res.string.post_unit_bas),
    )
    FieldGap()
    PostTextField(
        value = draft.breed,
        onValueChange = vm::setBreed,
        label = stringResource(Res.string.post_animal_breed),
        placeholder = stringResource(Res.string.post_animal_breed_example),
        error = fieldErrorText(PostField.Breed, errors[PostField.Breed], state.currentYear),
    )
    FieldGap()
    Row(horizontalArrangement = Arrangement.spacedBy(12.dp)) {
        Box(Modifier.weight(1f)) {
            PostTextField(
                value = draft.ageMonthsText,
                onValueChange = vm::setAgeMonths,
                label = stringResource(Res.string.post_animal_age),
                error = fieldErrorText(PostField.AgeMonths, errors[PostField.AgeMonths], state.currentYear),
                keyboardType = KeyboardType.Number,
                suffix = stringResource(Res.string.post_animal_age_suffix),
            )
        }
        Box(Modifier.weight(1f)) {
            PostTextField(
                value = draft.weightKgText,
                onValueChange = vm::setWeightKg,
                label = stringResource(Res.string.post_animal_weight),
                error = fieldErrorText(PostField.WeightKg, errors[PostField.WeightKg], state.currentYear),
                keyboardType = KeyboardType.Number,
                suffix = stringResource(Res.string.post_unit_kq),
            )
        }
    }
    FieldGap()
    SectionLabel(stringResource(Res.string.post_animal_sex))
    ChipFlow(
        options = listOf(AnimalSex.Female to stringResource(Res.string.post_animal_female), AnimalSex.Male to stringResource(Res.string.post_animal_male)),
        isSelected = { it == draft.sex },
        onClick = vm::setSex,
    )
    SwitchRow(stringResource(Res.string.post_animal_vaccinated), draft.vaccinated, vm::setVaccinated)
    FieldGap()
}

@Composable
private fun MachineryFields(state: PostUiState, vm: PostViewModel) {
    val draft = state.draft
    val errors = state.detailErrors
    Row(horizontalArrangement = Arrangement.spacedBy(12.dp)) {
        Box(Modifier.weight(1f)) {
            PostTextField(
                value = draft.brand,
                onValueChange = vm::setBrand,
                label = stringResource(Res.string.post_machinery_brand),
                placeholder = "Belarus",
                error = fieldErrorText(PostField.Brand, errors[PostField.Brand], state.currentYear),
            )
        }
        Box(Modifier.weight(1f)) {
            PostTextField(
                value = draft.model,
                onValueChange = vm::setModel,
                label = stringResource(Res.string.post_machinery_model),
                placeholder = "MTZ-82",
                error = fieldErrorText(PostField.Model, errors[PostField.Model], state.currentYear),
            )
        }
    }
    FieldGap()
    Row(horizontalArrangement = Arrangement.spacedBy(12.dp)) {
        Box(Modifier.weight(1f)) {
            PostTextField(
                value = draft.yearText,
                onValueChange = vm::setYear,
                label = stringResource(Res.string.post_machinery_year),
                placeholder = "2015",
                error = fieldErrorText(PostField.Year, errors[PostField.Year], state.currentYear),
                keyboardType = KeyboardType.Number,
            )
        }
        Box(Modifier.weight(1f)) {
            PostTextField(
                value = draft.engineHoursText,
                onValueChange = vm::setEngineHours,
                label = stringResource(Res.string.post_machinery_hours),
                error = fieldErrorText(PostField.EngineHours, errors[PostField.EngineHours], state.currentYear),
                keyboardType = KeyboardType.Number,
            )
        }
    }
    FieldGap()
    SectionLabel(stringResource(Res.string.post_machinery_condition))
    ChipFlow(
        options = listOf(
            MachineryCondition.New to stringResource(Res.string.post_machinery_new),
            MachineryCondition.Used to stringResource(Res.string.post_machinery_used),
            MachineryCondition.Repair to stringResource(Res.string.post_machinery_repair),
        ),
        isSelected = { it == draft.condition },
        onClick = vm::setCondition,
    )
    if (draft.effectiveDealType == DealType.Rent) {
        SwitchRow(stringResource(Res.string.post_machinery_driver), draft.withDriver, vm::setWithDriver)
    }
    FieldGap()
}

@Composable
private fun ServiceFields(state: PostUiState, vm: PostViewModel) {
    SwitchRow(stringResource(Res.string.post_service_equipment), state.draft.ownEquipment, vm::setOwnEquipment)
    FieldGap()
}

/** Price: mode, amount and one live line computed with derivePrice, in the seller's own unit only. */
@Composable
private fun PriceSection(state: PostUiState, vm: PostViewModel) {
    val draft = state.draft
    val unit = draft.effectiveUnit
    val unitLabel = stringResource(unit.labelRes())
    SectionLabel(stringResource(Res.string.post_price_section))

    when (draft.category) {
        PostCategory.Land, PostCategory.Market -> {
            val totalLabel = stringResource(
                when {
                    draft.category == PostCategory.Land -> Res.string.post_price_whole_land
                    else -> Res.string.post_price_all
                },
            )
            val unitModeLabel = when (unit) {
                PostUnit.Sot -> stringResource(Res.string.post_price_per_sot)
                PostUnit.Ha -> stringResource(Res.string.post_price_per_ha)
                PostUnit.Bas -> stringResource(Res.string.post_price_per_head)
                else -> stringResource(Res.string.post_price_per_unit, unitLabel)
            }
            Segmented(
                options = listOf(PriceMode.Total to totalLabel, PriceMode.Unit to unitModeLabel),
                selected = draft.priceMode,
                onSelect = vm::setPriceMode,
            )
            FieldGap()
        }
        PostCategory.Machinery -> if (draft.effectiveDealType == DealType.Rent) {
            HelpText(stringResource(Res.string.post_rent_basis))
            Spacer(Modifier.size(8.dp))
            ChipFlow(
                options = PostUnits.machineryRent.map { it to stringResource(Res.string.post_price_per_unit, stringResource(it.labelRes())) },
                isSelected = { it == unit },
                onClick = vm::setUnit,
            )
            FieldGap()
        }
        PostCategory.Service -> {
            HelpText(stringResource(Res.string.post_service_basis))
            Spacer(Modifier.size(8.dp))
            ChipFlow(
                options = PostUnits.service.map { it to stringResource(Res.string.post_price_per_unit, stringResource(it.labelRes())) },
                isSelected = { it == unit },
                onClick = vm::setUnit,
            )
            // The API's priceMode 'negotiable': no amount at all, the buyer calls to agree on the price.
            SwitchRow(stringResource(Res.string.post_service_negotiable), draft.negotiable, vm::setNegotiable)
            if (draft.negotiable) {
                Spacer(Modifier.size(4.dp))
                NoteCard(stringResource(Res.string.post_service_negotiable_note), Icons.Outlined.Call)
                return
            }
            FieldGap()
        }
        null -> Unit
    }

    val amountLabel = if (draft.effectivePriceMode == PriceMode.Unit) stringResource(Res.string.post_price_amount_per, unitLabel)
        else stringResource(Res.string.post_price_amount)
    PostTextField(
        value = draft.priceText,
        onValueChange = vm::setPrice,
        label = amountLabel,
        placeholder = "0",
        error = fieldErrorText(PostField.Price, state.detailErrors[PostField.Price], state.currentYear),
        keyboardType = KeyboardType.Decimal,
        suffix = "₼",
    )

    val line = livePriceLine(draft, unitLabel)
    if (line != null) {
        Spacer(Modifier.size(4.dp))
        NoteCard(line, Icons.Outlined.Calculate, strong = true)
    }
}

/** "1 sot = 425 ₼", "Hamısı: 1 650 ₼", "Qiymət: 45 000 ₼" or the rent example "7 gün = 1 400 ₼". Null until the numbers are valid. */
@Composable
private fun livePriceLine(draft: PostDraft, unitLabel: String): String? {
    val price = PostValidation.priceOf(draft) ?: return null
    return when (draft.category) {
        PostCategory.Land, PostCategory.Market ->
            if (draft.effectivePriceMode == PriceMode.Total) stringResource(Res.string.post_price_line_unit, unitLabel, formatAzn(price.unitQ))
            else stringResource(Res.string.post_price_line_total, formatAzn(price.totalQ))
        PostCategory.Machinery ->
            if (draft.effectiveDealType == DealType.Rent) exampleLine(draft.effectiveUnit, price.unitQ)
            else stringResource(Res.string.post_price_line_sale, formatAzn(price.totalQ))
        PostCategory.Service -> exampleLine(draft.effectiveUnit, price.unitQ)
        null -> null
    }
}

@Composable
private fun exampleLine(unit: PostUnit, unitQ: Long): String? {
    val (count, res) = when (unit) {
        PostUnit.Saat -> 8 to Res.string.post_example_saat
        PostUnit.Gun -> 7 to Res.string.post_example_gun
        PostUnit.Ay -> 3 to Res.string.post_example_ay
        PostUnit.Sot -> 20 to Res.string.post_example_sot
        PostUnit.Ha -> 5 to Res.string.post_example_ha
        else -> return null
    }
    return stringResource(res, formatAzn(unitQ * count))
}

/** Bottom-bar text listing what is still missing, e.g. "Doldurun: Başlıq, Qiymət". */
@Composable
internal fun missingFieldsText(errors: Map<PostField, FieldError>): String? {
    val missing = errors.filterValues { it == FieldError.Required }.keys
    if (missing.isEmpty()) {
        return if (errors.isNotEmpty()) stringResource(Res.string.post_fix_errors) else null
    }
    val names = missing.map { stringResource(it.labelRes()) }
    return stringResource(Res.string.post_missing, names.joinToString(", "))
}

@Composable
internal fun StepTitle(text: String) {
    Text(text, style = MaterialTheme.typography.titleLarge, color = SifteColors.Ink, modifier = Modifier.padding(bottom = 12.dp))
}
