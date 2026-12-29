package az.sifte.feature.post

import androidx.compose.runtime.rememberCoroutineScope
import androidx.lifecycle.compose.collectAsStateWithLifecycle
import az.sifte.core.network.AppPrefs
import kotlinx.coroutines.launch
import org.koin.compose.koinInject
import az.sifte.feature.post.res.*
import androidx.compose.foundation.background
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.heightIn
import androidx.compose.foundation.layout.navigationBarsPadding
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.verticalScroll
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.automirrored.outlined.Undo
import androidx.compose.material.icons.outlined.Check
import androidx.compose.material.icons.outlined.Close
import androidx.compose.material.icons.outlined.Delete
import androidx.compose.material.icons.outlined.Info
import androidx.compose.material.icons.outlined.MyLocation
import androidx.compose.material.icons.outlined.TouchApp
import androidx.compose.material3.CircularProgressIndicator
import androidx.compose.material3.Icon
import androidx.compose.material3.IconButton
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Surface
import androidx.compose.material3.Text
import androidx.compose.material3.TextButton
import androidx.compose.runtime.Composable
import androidx.compose.runtime.CompositionLocalProvider
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableIntStateOf
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.runtime.setValue
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import org.jetbrains.compose.resources.stringResource
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import az.sifte.core.designsystem.Dialog
import androidx.compose.ui.window.DialogProperties
import az.sifte.core.designsystem.SifteColors
import az.sifte.core.model.DistrictCenters
import az.sifte.core.ui.LatLng
import az.sifte.core.ui.MapPin
import az.sifte.core.ui.OsmMap
import az.sifte.core.ui.PrimaryButton
import az.sifte.core.ui.SecondaryButton

/** Where a map opens and how close. */
internal data class MapTarget(val center: LatLng, val zoom: Double)

internal const val GPS_ZOOM = 16.0
/** Wider than ~3 km on screen means too far out to tap a plot's corners. */
private const val MAX_DRAW_SPAN_DEG = 0.03
private const val PIN_ZOOM = 16.0

/**
 * Where the step-4 maps open: right after a district was picked by hand, that district; otherwise the drawn
 * plot, else the pin, else the chosen district, else the phone's position ("Mənim yerim"). Null: all of Azerbaijan.
 */
internal fun mapTarget(state: PostUiState): MapTarget? {
    val draft = state.draft
    val district = draft.district?.center
    val plot = if (draft.category == PostCategory.Land) draft.boundary else emptyList()
    val plotCenter = PlotGeometry.center(plot)
    val point = draft.point
    val gps = state.gpsFocus
    return when {
        state.mapOnDistrict && district != null -> MapTarget(district, DistrictCenters.DISTRICT_ZOOM)
        plotCenter != null -> MapTarget(plotCenter, PlotGeometry.zoomFor(plot))
        point != null -> MapTarget(point, PIN_ZOOM)
        district != null -> MapTarget(district, DistrictCenters.DISTRICT_ZOOM)
        gps != null -> MapTarget(gps, GPS_ZOOM)
        else -> null
    }
}

/** "19,8 sot" or "1,25 hektar". */
@Composable
internal fun areaLabel(sot: Double): String {
    val text = PlotGeometry.areaText(sot)
    return stringResource(if (text.hectares) Res.string.post_area_ha else Res.string.post_area_sot, text.number)
}

/** "Yazdığınız sahə: 20 sot. Xəritədə çəkilən: 27 sot — yoxlayın." when they differ by more than 25%. Never blocks. */
@Composable
private fun AreaMismatchNote(draft: PostDraft, drawnSot: Double) {
    val typed = PlotGeometry.typedAreaSot(draft) ?: return
    if (!PlotGeometry.mismatch(typed, drawnSot)) return
    Spacer(Modifier.size(8.dp))
    Row(
        Modifier.fillMaxWidth().background(SifteColors.Wheat.copy(alpha = 0.22f), RoundedCornerShape(14.dp)).padding(12.dp),
        verticalAlignment = Alignment.CenterVertically,
    ) {
        Icon(Icons.Outlined.Info, contentDescription = null, tint = SifteColors.Ink2, modifier = Modifier.size(22.dp))
        Spacer(Modifier.size(10.dp))
        Text(
            stringResource(Res.string.post_area_mismatch, areaLabel(typed), areaLabel(drawnSot)),
            style = MaterialTheme.typography.bodyLarge,
            color = SifteColors.Ink2,
        )
    }
}

/** Under the small map in step 4 (land): the drawn area, the mismatch note, or what is wrong with the outline. */
@Composable
internal fun PlotSummary(state: PostUiState) {
    val draft = state.draft
    val corners = PlotGeometry.normalize(draft.boundary)
    state.boundaryError?.let {
        Spacer(Modifier.size(8.dp))
        InlineError(stringResource(it.message))
    }
    if (corners.size >= PlotGeometry.MIN_POINTS) {
        val sot = PlotGeometry.areaSot(corners)
        Spacer(Modifier.size(8.dp))
        NoteCard(stringResource(Res.string.post_plot_drawn, areaLabel(sot)), Icons.Outlined.Check)
        AreaMismatchNote(draft, sot)
    } else if (corners.isNotEmpty() && state.boundaryError == null) {
        Spacer(Modifier.size(8.dp))
        InlineError(stringResource(Res.string.post_plot_incomplete))
    }
}


/**
 * "Xəritəni böyüt": the whole screen for the map. Pin mode places the listing's pin; for land, "Sahəni çək"
 * adds a corner per tap (numbered), fills the plot as it grows and shows its area live. Everything lands in
 * the draft at once, so rotation and process death keep it.
 */
@Composable
internal fun PlotMapEditor(
    state: PostUiState,
    vm: PostViewModel,
    drawing: Boolean,
    onDrawingChange: (Boolean) -> Unit,
    onMyLocation: (forPlot: Boolean) -> Unit,
    onClose: () -> Unit,
) {
    val draft = state.draft
    val isLand = draft.category == PostCategory.Land
    val prefs: AppPrefs = koinInject()
    val scope = rememberCoroutineScope()
    // Counts as seen until the stored answer arrives, so the hint never flashes.
    val seen by prefs.plotHintSeen.collectAsStateWithLifecycle(initialValue = true)
    var dismissed by rememberSaveable { mutableStateOf(false) }
    val showHint = !seen && !dismissed
    fun hintSeen() {
        dismissed = true
        scope.launch { prefs.setPlotHintSeen() }
    }
    // Opened with nothing to show (no plot, pin or district): look where the phone is, if already allowed.
    val target = remember { mapTarget(state) }
    LaunchedEffect(Unit) { if (target == null) vm.centerOnMe(quiet = true) }

    val corners = draft.boundary
    // A plot of 20 sot is ~45 m wide: corners can only be placed sensibly when zoomed in to street level.
    var spanDeg by remember { mutableStateOf(1.0) }
    var mapCenter by remember { mutableStateOf<LatLng?>(null) }
    var drawFocus by remember { mutableStateOf<LatLng?>(null) }
    var focusVersion by remember { mutableIntStateOf(0) }
    val tooFar = drawing && spanDeg > MAX_DRAW_SPAN_DEG
    LaunchedEffect(drawing) {
        if (drawing && corners.isEmpty()) drawFocus = draft.point ?: target?.center
    }
    val open = PlotGeometry.normalize(corners)
    LaunchedEffect(corners.isNotEmpty()) { if (corners.isNotEmpty() && showHint) hintSeen() }

    Dialog(
        onDismissRequest = onClose,
        properties = DialogProperties(usePlatformDefaultWidth = false, dismissOnClickOutside = false),
    ) {
        CompositionLocalProvider(LocalFocusChain provides null) {
            Surface(Modifier.fillMaxSize(), color = SifteColors.Ground) {
                Column(Modifier.fillMaxSize()) {
                    // Title row
                    Row(
                        Modifier.fillMaxWidth().padding(start = 16.dp, end = 4.dp, top = 8.dp, bottom = 4.dp),
                        verticalAlignment = Alignment.CenterVertically,
                    ) {
                        Text(
                            stringResource(Res.string.post_map_title),
                            style = MaterialTheme.typography.titleLarge,
                            color = SifteColors.Ink,
                            modifier = Modifier.weight(1f),
                        )
                        IconButton(onClick = onClose, modifier = Modifier.size(56.dp)) {
                            Icon(Icons.Outlined.Close, contentDescription = stringResource(Res.string.post_map_close), tint = SifteColors.Ink)
                        }
                    }
                    if (isLand) {
                        ChipFlow(
                            options = listOf(false to stringResource(Res.string.post_map_mode_pin), true to stringResource(Res.string.post_map_draw_plot)),
                            isSelected = { it == drawing },
                            onClick = onDrawingChange,
                            modifier = Modifier.padding(horizontal = 16.dp).padding(bottom = 8.dp),
                        )
                    }

                    Box(Modifier.weight(1f).fillMaxWidth()) {
                        OsmMap(
                            modifier = Modifier.fillMaxSize(),
                            center = target?.center,
                            zoom = target?.zoom ?: 7.5,
                            // While drawing, the pin is shown but not draggable (a drag would add a corner).
                            picked = if (drawing) null else draft.point,
                            pins = if (drawing) {
                                corners.mapIndexed { i, p -> MapPin("corner-$i", p.lat, p.lng, "${i + 1}") } +
                                    listOfNotNull(draft.point?.let { MapPin("pin", it.lat, it.lng, null) })
                            } else emptyList(),
                            onPick = if (drawing) { p -> if (!tooFar) vm.addCorner(p) } else vm::pickPoint,
                            onBounds = { w, so, e, n ->
                                spanDeg = maxOf(e - w, n - so)
                                mapCenter = LatLng((so + n) / 2, (w + e) / 2)
                            },
                            polygon = if (isLand) corners else emptyList(),
                            focus = state.gpsFocus ?: drawFocus,
                            focusZoom = GPS_ZOOM,
                            focusVersion = focusVersion,
                        )
                        if (tooFar) {
                            Surface(
                                // With no place chosen yet: closer to wherever the map is now.
                                onClick = { drawFocus = target?.center ?: draft.point ?: mapCenter; focusVersion++ },
                                shape = RoundedCornerShape(14.dp),
                                color = SifteColors.Ink.copy(alpha = 0.88f),
                                modifier = Modifier.align(Alignment.BottomCenter).padding(16.dp),
                            ) {
                                Text(
                                    stringResource(Res.string.post_map_zoom_in_to_draw),
                                    color = Color.White, fontSize = 16.sp, fontWeight = FontWeight.SemiBold,
                                    modifier = Modifier.padding(horizontal = 16.dp, vertical = 12.dp),
                                )
                            }
                        }
                        // "Mənim yerim" on the map
                        Surface(
                            onClick = { onMyLocation(drawing) },
                            enabled = !state.locating,
                            shape = RoundedCornerShape(14.dp),
                            color = MaterialTheme.colorScheme.surface,
                            shadowElevation = 4.dp,
                            modifier = Modifier.align(Alignment.TopEnd).padding(12.dp),
                        ) {
                            Row(Modifier.heightIn(min = 48.dp).padding(horizontal = 12.dp), verticalAlignment = Alignment.CenterVertically) {
                                if (state.locating) {
                                    CircularProgressIndicator(color = SifteColors.Field, modifier = Modifier.size(20.dp), strokeWidth = 2.dp)
                                } else {
                                    Icon(Icons.Outlined.MyLocation, contentDescription = null, tint = SifteColors.Field)
                                }
                                Spacer(Modifier.size(8.dp))
                                Text(stringResource(Res.string.post_place_my_location), fontSize = 16.sp, fontWeight = FontWeight.SemiBold, color = SifteColors.Ink)
                            }
                        }
                        if (drawing && showHint && corners.isEmpty()) {
                            Surface(
                                shape = RoundedCornerShape(16.dp),
                                color = SifteColors.Ink.copy(alpha = 0.88f),
                                modifier = Modifier.align(Alignment.Center).padding(24.dp),
                            ) {
                                Column(Modifier.padding(18.dp), horizontalAlignment = Alignment.CenterHorizontally) {
                                    Icon(Icons.Outlined.TouchApp, contentDescription = null, tint = SifteColors.FieldSoft, modifier = Modifier.size(40.dp))
                                    Spacer(Modifier.size(8.dp))
                                    Text(
                                        stringResource(Res.string.post_map_hint_corners),
                                        fontSize = 18.sp,
                                        fontWeight = FontWeight.Bold,
                                        color = SifteColors.FieldSoft,
                                    )
                                    TextButton(onClick = { hintSeen() }) {
                                        Text(stringResource(Res.string.post_map_hint_ok), fontSize = 17.sp, color = SifteColors.Wheat, fontWeight = FontWeight.Bold)
                                    }
                                }
                            }
                        }
                    }

                    // Bottom panel
                    Surface(color = MaterialTheme.colorScheme.surface, shadowElevation = 8.dp) {
                        Column(Modifier.fillMaxWidth().navigationBarsPadding().padding(16.dp)) {
                          // The notes scroll inside a capped height so the map keeps most of a small screen.
                          Column(Modifier.fillMaxWidth().heightIn(max = 170.dp).verticalScroll(rememberScrollState())) {
                            if (drawing) {
                                if (open.size >= PlotGeometry.MIN_POINTS) {
                                    val sot = PlotGeometry.areaSot(open)
                                    Text(
                                        stringResource(Res.string.post_area_approx, areaLabel(sot)),
                                        fontSize = 26.sp,
                                        fontWeight = FontWeight.ExtraBold,
                                        color = SifteColors.FieldDark,
                                    )
                                    Text(stringResource(Res.string.post_map_corners, open.size), style = MaterialTheme.typography.bodyLarge, color = SifteColors.Muted)
                                    AreaMismatchNote(draft, sot)
                                    PlotGeometry.problem(open)?.let { problem ->
                                        InlineError(stringResource(problem.toPostError().message))
                                    }
                                } else {
                                    Text(
                                        if (corners.isEmpty()) stringResource(Res.string.post_map_hint_corners)
                                        else stringResource(Res.string.post_map_corners, corners.size) + " · " + stringResource(Res.string.post_map_need_three),
                                        style = MaterialTheme.typography.bodyLarge,
                                        fontWeight = FontWeight.SemiBold,
                                        color = SifteColors.Ink2,
                                    )
                                }
                                if (state.plotFull) InlineError(stringResource(Res.string.post_map_plot_full))
                            } else {
                                HelpText(stringResource(Res.string.post_place_map_hint))
                            }
                            state.locationProblem?.let { problem ->
                                InlineError(
                                    stringResource(
                                        when (problem) {
                                            LocationProblem.Disabled -> Res.string.post_place_gps_off
                                            LocationProblem.NotFound -> Res.string.post_place_not_found
                                            LocationProblem.OutsideCountry -> Res.string.post_place_outside
                                        },
                                    ),
                                )
                            }
                          }
                            Spacer(Modifier.size(12.dp))
                            if (drawing) {
                                Row(horizontalArrangement = Arrangement.spacedBy(8.dp), modifier = Modifier.fillMaxWidth()) {
                                    SecondaryButton(
                                        text = stringResource(Res.string.post_map_undo),
                                        onClick = vm::undoCorner,
                                        enabled = corners.isNotEmpty(),
                                        icon = Icons.AutoMirrored.Outlined.Undo,
                                        modifier = Modifier.weight(1f),
                                    )
                                    SecondaryButton(
                                        text = stringResource(Res.string.post_map_clear),
                                        onClick = vm::clearCorners,
                                        enabled = corners.isNotEmpty(),
                                        icon = Icons.Outlined.Delete,
                                        modifier = Modifier.weight(1f),
                                    )
                                }
                                Spacer(Modifier.size(8.dp))
                            }
                            PrimaryButton(
                                text = stringResource(Res.string.post_map_done),
                                onClick = onClose,
                                // A plot needs 3 corners; with none drawn the seller may simply close.
                                enabled = !drawing || corners.isEmpty() || open.size >= PlotGeometry.MIN_POINTS,
                                icon = Icons.Outlined.Check,
                            )
                        }
                    }
                }
            }
        }
    }
}
