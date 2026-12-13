package az.kendli.feature.post

import android.Manifest
import androidx.activity.compose.rememberLauncherForActivityResult
import androidx.activity.result.contract.ActivityResultContracts
import androidx.compose.foundation.BorderStroke
import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxHeight
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.heightIn
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.items
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.verticalScroll
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.outlined.ExpandMore
import androidx.compose.material.icons.outlined.LocationOn
import androidx.compose.material.icons.outlined.MyLocation
import androidx.compose.material3.AlertDialog
import androidx.compose.material3.CircularProgressIndicator
import androidx.compose.material3.ExperimentalMaterial3Api
import androidx.compose.material3.HorizontalDivider
import androidx.compose.material3.Icon
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.ModalBottomSheet
import androidx.compose.material3.Surface
import androidx.compose.material3.Text
import androidx.compose.material3.TextButton
import androidx.compose.material3.rememberModalBottomSheetState
import androidx.compose.runtime.Composable
import androidx.compose.runtime.CompositionLocalProvider
import androidx.compose.runtime.getValue
import androidx.compose.runtime.key
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.semantics.Role
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import az.kendli.core.designsystem.KendliColors
import az.kendli.core.model.DistrictCenters
import az.kendli.core.ui.OsmMap
import az.kendli.core.ui.SecondaryButton
import java.util.Locale

/** Step 4: district (required), village and an optional pin on the map. */
@Composable
internal fun StepPlace(state: PostUiState, vm: PostViewModel) {
    val draft = state.draft
    var pickerOpen by rememberSaveable { mutableStateOf(false) }
    var explainLocation by rememberSaveable { mutableStateOf(false) }
    var locationDenied by rememberSaveable { mutableStateOf(false) }

    val permissions = rememberLauncherForActivityResult(ActivityResultContracts.RequestMultiplePermissions()) { result ->
        if (result.values.any { it }) { locationDenied = false; vm.locateMe() } else locationDenied = true
    }

    Column(Modifier.fillMaxSize().verticalScroll(rememberScrollState()).padding(16.dp)) {
        StepTitle(stringResource(R.string.post_place_title))

        SecondaryButton(
            text = stringResource(if (state.locating) R.string.post_place_locating else R.string.post_place_my_location),
            onClick = { if (vm.hasLocationPermission()) vm.locateMe() else explainLocation = true },
            enabled = !state.locating,
            icon = Icons.Outlined.MyLocation,
            modifier = Modifier.fillMaxWidth(),
        )
        if (state.locating) {
            Spacer(Modifier.size(8.dp))
            Row(verticalAlignment = Alignment.CenterVertically) {
                CircularProgressIndicator(color = KendliColors.Field, modifier = Modifier.size(20.dp), strokeWidth = 2.dp)
                Spacer(Modifier.size(8.dp))
                HelpText(stringResource(R.string.post_place_locating_hint))
            }
        }
        state.locationProblem?.let { problem ->
            InlineError(
                stringResource(
                    when (problem) {
                        LocationProblem.Disabled -> R.string.post_place_gps_off
                        LocationProblem.NotFound -> R.string.post_place_not_found
                        LocationProblem.OutsideCountry -> R.string.post_place_outside
                    },
                ),
            )
        }
        if (locationDenied) InlineError(stringResource(R.string.post_place_denied))
        FieldGap()

        SectionLabel(stringResource(R.string.post_field_district))
        PickerField(
            text = draft.district?.name ?: stringResource(R.string.post_place_choose_district),
            placeholder = draft.district == null,
            onClick = { pickerOpen = true; if (state.districts !is Remote.Ready) vm.loadDistricts() },
        )
        FieldGap()

        PostTextField(
            value = draft.village,
            onValueChange = vm::setVillage,
            label = stringResource(R.string.post_place_village),
            placeholder = stringResource(if (draft.district == null) R.string.post_place_village_first else R.string.post_place_village_hint),
            error = fieldErrorText(PostField.Village, state.placeErrors[PostField.Village], state.currentYear),
        )
        if (state.villageSuggestions.isNotEmpty() && draft.district != null) {
            Surface(shape = RoundedCornerShape(14.dp), color = MaterialTheme.colorScheme.surface, border = BorderStroke(1.dp, KendliColors.Line), modifier = Modifier.fillMaxWidth()) {
                Column {
                    state.villageSuggestions.forEachIndexed { i, name ->
                        if (i > 0) HorizontalDivider(color = KendliColors.Line)
                        Row(
                            Modifier.fillMaxWidth().heightIn(min = 52.dp).clickable(role = Role.Button) { vm.pickVillage(name) }.padding(horizontal = 16.dp),
                            verticalAlignment = Alignment.CenterVertically,
                        ) {
                            Icon(Icons.Outlined.LocationOn, contentDescription = null, tint = KendliColors.Muted)
                            Spacer(Modifier.size(10.dp))
                            Text(name, style = MaterialTheme.typography.bodyLarge, color = KendliColors.Ink)
                        }
                    }
                }
            }
        }
        FieldGap()

        SectionLabel(stringResource(R.string.post_place_map))
        HelpText(stringResource(R.string.post_place_map_hint))
        Spacer(Modifier.size(8.dp))
        // Right after a district is picked the map shows that district; otherwise the pin, else the district.
        val districtCenter = draft.district?.center
        val showDistrict = districtCenter != null && (state.mapOnDistrict || draft.point == null)
        key(state.mapVersion) {
            OsmMap(
                modifier = Modifier.fillMaxWidth().height(300.dp).clip(RoundedCornerShape(16.dp)),
                center = if (showDistrict) districtCenter else draft.point,
                zoom = when {
                    showDistrict -> DistrictCenters.DISTRICT_ZOOM
                    draft.point != null -> 14.0
                    else -> 7.5
                },
                picked = draft.point,
                onPick = vm::pickPoint,
            )
        }
        if (draft.point != null) {
            Spacer(Modifier.size(8.dp))
            NoteCard(stringResource(R.string.post_place_pin_set), Icons.Outlined.LocationOn)
        }
        Spacer(Modifier.size(24.dp))
    }

    if (pickerOpen) DistrictPicker(state, vm, onClose = { pickerOpen = false })

    if (explainLocation) {
        AlertDialog(
            onDismissRequest = { explainLocation = false },
            title = { Text(stringResource(R.string.post_location_why_title)) },
            text = { Text(stringResource(R.string.post_location_why_body), style = MaterialTheme.typography.bodyLarge) },
            confirmButton = {
                TextButton(onClick = {
                    explainLocation = false
                    permissions.launch(arrayOf(Manifest.permission.ACCESS_FINE_LOCATION, Manifest.permission.ACCESS_COARSE_LOCATION))
                }) { Text(stringResource(R.string.post_allow), color = KendliColors.Field) }
            },
            dismissButton = {
                TextButton(onClick = { explainLocation = false }) { Text(stringResource(R.string.post_not_now), color = KendliColors.Ink2) }
            },
        )
    }
}

/** Looks like a text field, opens a list. */
@Composable
private fun PickerField(text: String, placeholder: Boolean, onClick: () -> Unit) {
    Surface(
        onClick = onClick,
        shape = RoundedCornerShape(14.dp),
        color = MaterialTheme.colorScheme.surface,
        border = BorderStroke(1.5.dp, if (placeholder) KendliColors.Line else KendliColors.Field),
        modifier = Modifier.fillMaxWidth().heightIn(min = 56.dp),
    ) {
        Row(Modifier.padding(horizontal = 16.dp, vertical = 14.dp), verticalAlignment = Alignment.CenterVertically) {
            Icon(Icons.Outlined.LocationOn, contentDescription = null, tint = if (placeholder) KendliColors.Muted else KendliColors.Field)
            Spacer(Modifier.size(10.dp))
            Text(
                text,
                fontSize = 17.sp,
                fontWeight = if (placeholder) FontWeight.Normal else FontWeight.Bold,
                color = if (placeholder) KendliColors.Muted else KendliColors.Ink,
                modifier = Modifier.weight(1f),
            )
            Icon(Icons.Outlined.ExpandMore, contentDescription = null, tint = KendliColors.Muted)
        }
    }
}

@OptIn(ExperimentalMaterial3Api::class)
@Composable
private fun DistrictPicker(state: PostUiState, vm: PostViewModel, onClose: () -> Unit) {
    val sheet = rememberModalBottomSheetState(skipPartiallyExpanded = true)
    var query by rememberSaveable { mutableStateOf("") }
    // The sheet is its own window: its search field must not join the step's "Next" chain.
    ModalBottomSheet(onDismissRequest = onClose, sheetState = sheet, containerColor = KendliColors.Ground) { CompositionLocalProvider(LocalFocusChain provides null) {
        Column(Modifier.fillMaxWidth().fillMaxHeight(0.9f).padding(horizontal = 16.dp)) {
            Text(stringResource(R.string.post_place_choose_district), style = MaterialTheme.typography.titleLarge, color = KendliColors.Ink)
            Spacer(Modifier.size(12.dp))
            PostTextField(
                value = query,
                onValueChange = { query = it.take(40) },
                label = stringResource(R.string.post_place_search_district),
                placeholder = stringResource(R.string.post_place_search_example),
            )
            Spacer(Modifier.size(8.dp))
            when (val districts = state.districts) {
                is Remote.Ready -> {
                    val filtered = remember(districts.items, query) { filterDistricts(districts.items, query) }
                    if (filtered.isEmpty()) {
                        HelpText(stringResource(R.string.post_place_no_district), Modifier.padding(vertical = 16.dp))
                    } else {
                        LazyColumn(Modifier.fillMaxWidth().weight(1f)) {
                            items(filtered, key = { it.id }) { d ->
                                val selected = d.id == state.draft.district?.id
                                Row(
                                    Modifier.fillMaxWidth().heightIn(min = 56.dp)
                                        .clickable(role = Role.Button) { vm.selectDistrict(d); onClose() }
                                        .padding(horizontal = 8.dp),
                                    verticalAlignment = Alignment.CenterVertically,
                                ) {
                                    Text(
                                        d.name,
                                        fontSize = 17.sp,
                                        fontWeight = if (selected) FontWeight.ExtraBold else FontWeight.Medium,
                                        color = if (selected) KendliColors.FieldDark else KendliColors.Ink,
                                    )
                                }
                                HorizontalDivider(color = KendliColors.Line)
                            }
                        }
                    }
                }
                is Remote.Failed -> Column(Modifier.padding(vertical = 16.dp)) {
                    InlineError(stringResource(districts.error.message))
                    Spacer(Modifier.size(8.dp))
                    SecondaryButton(stringResource(R.string.post_retry), onClick = vm::loadDistricts)
                }
                Remote.Loading, Remote.Idle -> Box(Modifier.fillMaxWidth().height(160.dp), contentAlignment = Alignment.Center) {
                    CircularProgressIndicator(color = KendliColors.Field)
                }
            }
            Spacer(Modifier.size(8.dp))
        }
    } }
}

/** Case- and accent-insensitive "contains" search, so "seki" finds "Şəki". */
internal fun filterDistricts(all: List<District>, query: String): List<District> {
    val q = foldAz(query.trim())
    if (q.isEmpty()) return all
    return all.filter { foldAz(it.name).contains(q) }
}

internal fun foldAz(s: String): String = s.lowercase(Locale.ROOT)
    .replace('ə', 'e').replace('ş', 's').replace('ç', 'c').replace('ğ', 'g')
    // "İ".lowercase() gives "i" + a combining dot above; drop the dot.
    .replace('ı', 'i').replace('ö', 'o').replace('ü', 'u').replace("̇", "")
