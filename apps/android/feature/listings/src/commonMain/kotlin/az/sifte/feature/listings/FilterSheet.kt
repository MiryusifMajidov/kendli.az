package az.sifte.feature.listings

import org.jetbrains.compose.resources.StringResource
import az.sifte.feature.listings.res.*
import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.ExperimentalLayoutApi
import androidx.compose.foundation.layout.FlowRow
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.heightIn
import androidx.compose.foundation.layout.imePadding
import androidx.compose.foundation.layout.navigationBarsPadding
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.items
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.text.KeyboardOptions
import androidx.compose.foundation.verticalScroll
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.automirrored.outlined.KeyboardArrowRight
import androidx.compose.material.icons.outlined.Check
import androidx.compose.material.icons.outlined.Search
import az.sifte.core.designsystem.AlertDialog
import androidx.compose.material3.ExperimentalMaterial3Api
import androidx.compose.material3.HorizontalDivider
import androidx.compose.material3.Icon
import androidx.compose.material3.MaterialTheme
import az.sifte.core.designsystem.ModalBottomSheet
import androidx.compose.material3.OutlinedTextField
import androidx.compose.material3.OutlinedTextFieldDefaults
import androidx.compose.material3.Surface
import androidx.compose.material3.Text
import androidx.compose.material3.TextButton
import androidx.compose.material3.rememberModalBottomSheetState
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.saveable.Saver
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.runtime.setValue
import androidx.compose.foundation.BorderStroke
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.graphics.Color
import org.jetbrains.compose.resources.stringResource
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.input.KeyboardType
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import az.sifte.core.designsystem.SifteColors
import az.sifte.core.model.Category
import az.sifte.core.model.UnitLabelAz
import az.sifte.core.ui.SifteChip
import az.sifte.core.ui.PrimaryButton
import az.sifte.core.ui.SecondaryButton

/** The "Filtr" sheet: every filter the search API offers for this category, applied with one button. */
@OptIn(ExperimentalMaterial3Api::class, ExperimentalLayoutApi::class)
@Composable
internal fun FilterSheet(
    state: BrowseUiState,
    onApply: (BrowseFilters) -> Unit,
    onDismiss: () -> Unit,
) {
    val start = state.filters
    val category = start.category
    val units = unitsFor(category)
    val sheetState = rememberModalBottomSheetState(skipPartiallyExpanded = true)

    var dealType by rememberSaveable { mutableStateOf(start.dealType) }
    var districtId by rememberSaveable { mutableStateOf(start.districtId) }
    var priceMin by rememberSaveable { mutableStateOf(start.priceMin?.let(::plainMoney).orEmpty()) }
    var priceMax by rememberSaveable { mutableStateOf(start.priceMax?.let(::plainMoney).orEmpty()) }
    var unit by rememberSaveable { mutableStateOf(start.unit?.takeIf { it in units } ?: units.first()) }
    var unitMin by rememberSaveable { mutableStateOf(start.unitPriceMin?.let(::plainMoney).orEmpty()) }
    var unitMax by rememberSaveable { mutableStateOf(start.unitPriceMax?.let(::plainMoney).orEmpty()) }
    var areaMin by rememberSaveable { mutableStateOf(start.areaMinSot?.let(::plain).orEmpty()) }
    var areaMax by rememberSaveable { mutableStateOf(start.areaMaxSot?.let(::plain).orEmpty()) }
    var features by rememberSaveable(stateSaver = FeatureSetSaver) { mutableStateOf(start.features) }
    var sort by rememberSaveable { mutableStateOf(start.sort) }
    var problem by remember { mutableStateOf<StringResource?>(null) }
    var pickDistrict by rememberSaveable { mutableStateOf(false) }

    fun reset() {
        dealType = DealType.All; districtId = null; priceMin = ""; priceMax = ""; unit = units.first()
        unitMin = ""; unitMax = ""; areaMin = ""; areaMax = ""; features = emptySet(); sort = BrowseSort.Newest; problem = null
    }

    fun applyDraft() {
        val badMoney = listOf(priceMin, priceMax, unitMin, unitMax).any { it.isNotBlank() && parseMoney(it) == null }
        if (badMoney) { problem = Res.string.listings_filter_bad_price; return }
        val badNumber = category == Category.Land && listOf(areaMin, areaMax).any { it.isNotBlank() && parseAmount(it) == null }
        if (badNumber) { problem = Res.string.listings_filter_bad_number; return }
        val uMin = parseMoney(unitMin)
        val uMax = parseMoney(unitMax)
        val next = start.copy(
            dealType = dealType,
            districtId = districtId,
            priceMin = parseMoney(priceMin),
            priceMax = parseMoney(priceMax),
            // Without a unit price or a sort by it there is no unit filter, so clearing the fields really clears it.
            unit = if (uMin != null || uMax != null || sort == BrowseSort.UnitPriceAsc) unit else null,
            unitPriceMin = uMin,
            unitPriceMax = uMax,
            areaMinSot = if (category == Category.Land) parseAmount(areaMin, 1_000_000.0) else null,
            areaMaxSot = if (category == Category.Land) parseAmount(areaMax, 1_000_000.0) else null,
            features = if (category == Category.Land) features else emptySet(),
            sort = sort,
        )
        problem = when (next.problem()) {
            FilterProblem.PriceRange -> Res.string.listings_filter_price_range
            FilterProblem.UnitPriceRange -> Res.string.listings_filter_unit_price_range
            FilterProblem.AreaRange -> Res.string.listings_filter_area_range
            null -> null
        }
        if (problem == null) onApply(next)
    }

    ModalBottomSheet(onDismissRequest = onDismiss, sheetState = sheetState, containerColor = Color.White) {
        Column(Modifier.fillMaxWidth().imePadding().navigationBarsPadding()) {
            Text(
                stringResource(Res.string.listings_filter_title),
                style = MaterialTheme.typography.headlineMedium,
                fontSize = 24.sp,
                modifier = Modifier.padding(horizontal = 20.dp),
            )
            Column(
                Modifier.weight(1f, fill = false).verticalScroll(rememberScrollState()).padding(horizontal = 20.dp, vertical = 8.dp),
                verticalArrangement = Arrangement.spacedBy(20.dp),
            ) {
                if (category == Category.Land || category == Category.Machinery) {
                    Section(stringResource(Res.string.listings_filter_deal)) {
                        FlowRow(horizontalArrangement = Arrangement.spacedBy(8.dp), verticalArrangement = Arrangement.spacedBy(8.dp)) {
                            DealType.entries.forEach { d -> SifteChip(stringResource(dealLabel(d)), dealType == d, { dealType = d }) }
                        }
                    }
                }

                Section(stringResource(Res.string.listings_filter_district)) {
                    Surface(
                        onClick = { pickDistrict = true },
                        shape = RoundedCornerShape(14.dp),
                        border = BorderStroke(1.5.dp, SifteColors.Line),
                        color = Color.White,
                        modifier = Modifier.fillMaxWidth().heightIn(min = 56.dp),
                    ) {
                        Row(Modifier.padding(horizontal = 16.dp), verticalAlignment = Alignment.CenterVertically) {
                            Text(
                                state.districtName(districtId) ?: stringResource(Res.string.listings_filter_all_districts),
                                style = MaterialTheme.typography.bodyLarge, fontSize = 17.sp, modifier = Modifier.weight(1f),
                            )
                            Icon(Icons.AutoMirrored.Outlined.KeyboardArrowRight, contentDescription = null, tint = SifteColors.Muted)
                        }
                    }
                }

                Section(stringResource(Res.string.listings_filter_price)) {
                    RangeFields(priceMin, { priceMin = it }, priceMax, { priceMax = it }, suffix = "₼")
                }

                if (category == Category.Land) {
                    Section(stringResource(Res.string.listings_filter_area)) {
                        RangeFields(areaMin, { areaMin = it }, areaMax, { areaMax = it }, suffix = stringResource(Res.string.listings_area_suffix))
                    }
                }

                Section(stringResource(Res.string.listings_filter_unit_price)) {
                    if (units.size > 1) {
                        FlowRow(horizontalArrangement = Arrangement.spacedBy(8.dp), verticalArrangement = Arrangement.spacedBy(8.dp)) {
                            units.forEach { u -> SifteChip(stringResource(Res.string.listings_filter_per_unit, UnitLabelAz[u] ?: u), unit == u, { unit = u }) }
                        }
                        Spacer(Modifier.size(10.dp))
                    }
                    RangeFields(unitMin, { unitMin = it }, unitMax, { unitMax = it }, suffix = "₼ / ${UnitLabelAz[unit] ?: unit}")
                }

                if (category == Category.Land) {
                    Section(stringResource(Res.string.listings_filter_features)) {
                        FlowRow(horizontalArrangement = Arrangement.spacedBy(8.dp), verticalArrangement = Arrangement.spacedBy(8.dp)) {
                            LandFeature.entries.forEach { f ->
                                SifteChip(stringResource(featureLabel(f)), f in features, { features = if (f in features) features - f else features + f })
                            }
                        }
                    }
                }

                Section(stringResource(Res.string.listings_filter_sort)) {
                    FlowRow(horizontalArrangement = Arrangement.spacedBy(8.dp), verticalArrangement = Arrangement.spacedBy(8.dp)) {
                        BrowseSort.entries.forEach { s -> SifteChip(stringResource(sortLabel(s)), sort == s, { sort = s }) }
                    }
                }
            }

            HorizontalDivider(color = SifteColors.Line)
            problem?.let {
                Text(stringResource(it), color = SifteColors.Danger, style = MaterialTheme.typography.bodyLarge, modifier = Modifier.padding(start = 20.dp, end = 20.dp, top = 12.dp))
            }
            Row(Modifier.padding(horizontal = 20.dp, vertical = 12.dp), horizontalArrangement = Arrangement.spacedBy(12.dp), verticalAlignment = Alignment.CenterVertically) {
                SecondaryButton(stringResource(Res.string.listings_filter_reset), ::reset)
                PrimaryButton(stringResource(Res.string.listings_filter_apply), ::applyDraft, Modifier.weight(1f))
            }
        }
    }

    if (pickDistrict) {
        DistrictPicker(
            districts = state.districts,
            selected = districtId,
            onPick = { districtId = it; pickDistrict = false },
            onDismiss = { pickDistrict = false },
        )
    }
}

@Composable
private fun Section(title: String, content: @Composable () -> Unit) {
    Column {
        Text(title, style = MaterialTheme.typography.titleMedium, modifier = Modifier.padding(bottom = 10.dp))
        content()
    }
}

@Composable
private fun RangeFields(min: String, onMin: (String) -> Unit, max: String, onMax: (String) -> Unit, suffix: String) {
    Row(horizontalArrangement = Arrangement.spacedBy(12.dp)) {
        NumberField(stringResource(Res.string.listings_filter_min), min, onMin, suffix, Modifier.weight(1f))
        NumberField(stringResource(Res.string.listings_filter_max), max, onMax, suffix, Modifier.weight(1f))
    }
}

@Composable
private fun NumberField(label: String, value: String, onValue: (String) -> Unit, suffix: String, modifier: Modifier) {
    OutlinedTextField(
        value = value,
        onValueChange = { text -> onValue(text.filter { it.isDigit() || it == ',' || it == '.' || it == ' ' }.take(12)) },
        label = { Text(label) },
        suffix = { Text(suffix, color = SifteColors.Muted) },
        singleLine = true,
        keyboardOptions = KeyboardOptions(keyboardType = KeyboardType.Decimal),
        textStyle = MaterialTheme.typography.bodyLarge.copy(fontSize = 17.sp),
        shape = RoundedCornerShape(14.dp),
        colors = OutlinedTextFieldDefaults.colors(focusedBorderColor = SifteColors.Field, unfocusedBorderColor = SifteColors.Line, focusedLabelColor = SifteColors.Field),
        modifier = modifier,
    )
}

/** A searchable list of districts; the first row clears the choice. */
@Composable
private fun DistrictPicker(districts: List<District>, selected: Int?, onPick: (Int?) -> Unit, onDismiss: () -> Unit) {
    var query by remember { mutableStateOf("") }
    val shown = remember(districts, query) {
        filterDistricts(districts, query)
    }
    AlertDialog(
        onDismissRequest = onDismiss,
        containerColor = Color.White,
        title = { Text(stringResource(Res.string.listings_filter_district)) },
        text = {
            Column {
                OutlinedTextField(
                    value = query,
                    onValueChange = { query = it.take(40) },
                    placeholder = { Text(stringResource(Res.string.listings_filter_district_search)) },
                    leadingIcon = { Icon(Icons.Outlined.Search, contentDescription = null) },
                    singleLine = true,
                    shape = RoundedCornerShape(14.dp),
                    colors = OutlinedTextFieldDefaults.colors(focusedBorderColor = SifteColors.Field, unfocusedBorderColor = SifteColors.Line),
                    modifier = Modifier.fillMaxWidth(),
                )
                Spacer(Modifier.size(8.dp))
                if (districts.isEmpty()) {
                    Text(stringResource(Res.string.listings_filter_districts_unavailable), style = MaterialTheme.typography.bodyLarge, color = SifteColors.Muted)
                } else if (shown.isEmpty()) {
                    Text(stringResource(Res.string.listings_filter_no_district), style = MaterialTheme.typography.bodyLarge, color = SifteColors.Muted)
                }
                LazyColumn(Modifier.heightIn(max = 380.dp)) {
                    if (query.isBlank()) item { PickerRow(stringResource(Res.string.listings_filter_all_districts), selected == null) { onPick(null) } }
                    items(shown, key = { it.id }) { d -> PickerRow(d.name, selected == d.id) { onPick(d.id) } }
                }
            }
        },
        confirmButton = {
            TextButton(onClick = onDismiss, modifier = Modifier.heightIn(min = 48.dp)) {
                Text(stringResource(Res.string.listings_close), color = SifteColors.Field, fontWeight = FontWeight.Bold)
            }
        },
    )
}

@Composable
private fun PickerRow(text: String, selected: Boolean, onClick: () -> Unit) {
    Row(
        Modifier.fillMaxWidth().heightIn(min = 52.dp).clickable(onClick = onClick).padding(horizontal = 4.dp),
        verticalAlignment = Alignment.CenterVertically,
    ) {
        Text(
            text, style = MaterialTheme.typography.bodyLarge, fontSize = 17.sp,
            fontWeight = if (selected) FontWeight.Bold else FontWeight.Normal,
            color = if (selected) SifteColors.FieldDark else SifteColors.Ink,
            modifier = Modifier.weight(1f),
        )
        if (selected) Icon(Icons.Outlined.Check, contentDescription = null, tint = SifteColors.Field)
    }
}

internal fun dealLabel(d: DealType): StringResource = when (d) {
    DealType.All -> Res.string.listings_all
    DealType.Sale -> Res.string.listings_deal_sale
    DealType.Rent -> Res.string.listings_deal_rent
}

internal fun sortLabel(s: BrowseSort): StringResource = when (s) {
    BrowseSort.Newest -> Res.string.listings_sort_newest
    BrowseSort.PriceAsc -> Res.string.listings_sort_price_asc
    BrowseSort.PriceDesc -> Res.string.listings_sort_price_desc
    BrowseSort.UnitPriceAsc -> Res.string.listings_sort_unit_price
}

internal fun featureLabel(f: LandFeature): StringResource = when (f) {
    LandFeature.HasWater -> Res.string.listings_feature_water
    LandFeature.HasDocument -> Res.string.listings_feature_document
    LandFeature.NearRoad -> Res.string.listings_feature_road
    LandFeature.HasPower -> Res.string.listings_feature_power
}

internal fun errorText(e: ListingsError): StringResource = when (e) {
    ListingsError.Network -> Res.string.listings_error_network
    ListingsError.RateLimited -> Res.string.listings_error_rate_limited
    ListingsError.DemoListing -> Res.string.listings_error_demo_listing
    ListingsError.NoPhone -> Res.string.listings_error_no_phone
    ListingsError.NotFound -> Res.string.listings_error_not_found
    ListingsError.SavedSearchLimit -> Res.string.listings_error_saved_limit
    ListingsError.Invalid -> Res.string.listings_error_invalid
    ListingsError.SignIn -> Res.string.listings_error_sign_in
    ListingsError.Server -> Res.string.listings_error_server
}

/** Keeps the chosen land features across rotation and process death (as their API names). */
private val FeatureSetSaver = Saver<Set<LandFeature>, String>(
    save = { set -> set.joinToString(",") { it.api } },
    restore = { saved -> saved.split(',').mapNotNull { LandFeature.of(it) }.toSet() },
)
