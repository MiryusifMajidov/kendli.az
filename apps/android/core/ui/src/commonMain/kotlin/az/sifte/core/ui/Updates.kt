package az.sifte.core.ui

import androidx.compose.foundation.Image
import androidx.compose.foundation.background
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.ExperimentalLayoutApi
import androidx.compose.foundation.layout.FlowRow
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.safeDrawingPadding
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.verticalScroll
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Surface
import androidx.compose.material3.Text
import androidx.compose.material3.TextButton
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.saveable.rememberSaveableStateHolder
import androidx.compose.ui.Alignment
import androidx.compose.ui.ExperimentalComposeUiApi
import androidx.compose.ui.Modifier
import androidx.compose.ui.backhandler.BackHandler
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.platform.LocalDensity
import androidx.compose.ui.semantics.LiveRegionMode
import androidx.compose.ui.semantics.heading
import androidx.compose.ui.semantics.liveRegion
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.unit.dp
import androidx.lifecycle.Lifecycle
import androidx.lifecycle.compose.LocalLifecycleOwner
import androidx.lifecycle.compose.collectAsStateWithLifecycle
import androidx.lifecycle.repeatOnLifecycle
import az.sifte.core.designsystem.SifteColors
import az.sifte.core.network.AppUpdate
import az.sifte.core.network.AppUpdates
import az.sifte.core.network.ClientApp
import az.sifte.core.network.storeLinks
import az.sifte.core.ui.res.Res
import az.sifte.core.ui.res.ui_logo
import az.sifte.core.ui.res.ui_update_action
import az.sifte.core.ui.res.ui_update_body
import az.sifte.core.ui.res.ui_update_later
import az.sifte.core.ui.res.ui_update_note
import az.sifte.core.ui.res.ui_update_title
import org.jetbrains.compose.resources.painterResource
import org.jetbrains.compose.resources.stringResource
import org.koin.compose.koinInject

/**
 * Around the whole app: while the server says this build is too old, only the update screen exists. The [app]'s
 * screens, dialogs and links are gone then, but what was open and typed is kept and comes back with them.
 */
@Composable
fun UpdateGate(onBack: () -> Unit, onDarkScreen: (Boolean) -> Unit, app: @Composable () -> Unit) {
    val updates: AppUpdates = koinInject()
    val update by updates.state.collectAsStateWithLifecycle()
    val owner = LocalLifecycleOwner.current
    LaunchedEffect(updates) { updates.watch() }
    LaunchedEffect(updates, owner) { owner.lifecycle.repeatOnLifecycle(Lifecycle.State.STARTED) { updates.refresh() } }
    val screens = rememberSaveableStateHolder()
    when (val now = update) {
        null -> Unit
        is AppUpdate.Required -> {
            LaunchedEffect(Unit) { onDarkScreen(false) }
            UpdateScreen(now, onBack)
        }
        else -> screens.SaveableStateProvider("app", app)
    }
}

@OptIn(ExperimentalComposeUiApi::class)
@Composable
private fun UpdateScreen(update: AppUpdate.Required, onBack: () -> Unit) {
    val openStore = rememberOpenStore(update.storeUrl)
    BackHandler { onBack() }
    // Already large: past 40 dp its longest word would no longer fit a small phone.
    val titleStyle = MaterialTheme.typography.headlineMedium.let { style ->
        with(LocalDensity.current) { if (style.fontSize.toDp() > 40.dp) style.copy(fontSize = 40.dp.toSp(), lineHeight = 48.dp.toSp()) else style }
    }
    Column(Modifier.fillMaxSize().background(SifteColors.Ground).safeDrawingPadding().padding(24.dp)) {
        // Long or very large text scrolls; the button always stays in sight.
        Column(
            Modifier.weight(1f).fillMaxWidth().verticalScroll(rememberScrollState()),
            horizontalAlignment = Alignment.Start,
            verticalArrangement = Arrangement.spacedBy(16.dp, Alignment.CenterVertically),
        ) {
            Image(painterResource(Res.drawable.ui_logo), contentDescription = "siftə.az", modifier = Modifier.padding(bottom = 16.dp))
            Text(stringResource(Res.string.ui_update_title), style = titleStyle, color = SifteColors.Field, modifier = Modifier.semantics { heading() })
            Text(
                update.message?.let { if (appLanguage() == "ru") it.ru else it.az } ?: stringResource(Res.string.ui_update_body),
                style = MaterialTheme.typography.bodyLarge,
                color = SifteColors.Ink2,
            )
        }
        PrimaryButton(stringResource(Res.string.ui_update_action), openStore, Modifier.padding(top = 16.dp))
    }
}

/** "There is a new version", once per version. Belongs above the tabs, where nothing is being typed. */
@OptIn(ExperimentalLayoutApi::class)
@Composable
fun UpdateNote() {
    val updates: AppUpdates = koinInject()
    val update by updates.state.collectAsStateWithLifecycle()
    val note = update as? AppUpdate.Suggested ?: return
    val openStore = rememberOpenStore(note.storeUrl)
    LaunchedEffect(note.latestBuild) { updates.noteShown(note.latestBuild) }
    Surface(
        Modifier.fillMaxWidth().padding(12.dp).semantics { liveRegion = LiveRegionMode.Polite },
        shape = RoundedCornerShape(16.dp),
        color = Color.White,
        shadowElevation = 4.dp,
    ) {
        FlowRow(
            Modifier.padding(start = 16.dp, end = 4.dp, top = 4.dp, bottom = 4.dp),
            horizontalArrangement = Arrangement.SpaceBetween,
            itemVerticalAlignment = Alignment.CenterVertically,
        ) {
            Text(stringResource(Res.string.ui_update_note), style = MaterialTheme.typography.bodyMedium, modifier = Modifier.padding(vertical = 8.dp))
            FlowRow {
                TextButton(updates::closeNote) { Text(stringResource(Res.string.ui_update_later), style = MaterialTheme.typography.labelLarge, color = SifteColors.Muted) }
                TextButton({ openStore(); updates.closeNote() }) { Text(stringResource(Res.string.ui_update_action), style = MaterialTheme.typography.labelLarge) }
            }
        }
    }
}

@Composable
private fun rememberOpenStore(storeUrl: String?): () -> Unit {
    val app: ClientApp = koinInject()
    val actions = rememberPlatformActions()
    return { storeLinks(app.platform, storeUrl).any(actions::openUrl) }
}
