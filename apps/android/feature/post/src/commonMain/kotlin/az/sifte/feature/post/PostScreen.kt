package az.sifte.feature.post

import az.sifte.core.ui.appLanguage
import androidx.compose.ui.platform.LocalDensity
import az.sifte.feature.post.res.*
import az.sifte.core.ui.nowMillis
import androidx.compose.ui.backhandler.BackHandler
import androidx.compose.foundation.background
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.ExperimentalLayoutApi
import androidx.compose.foundation.layout.WindowInsets
import androidx.compose.foundation.layout.ime
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.imePadding
import androidx.compose.foundation.layout.navigationBarsPadding
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.automirrored.outlined.ArrowForward
import androidx.compose.material.icons.outlined.CloudUpload
import androidx.compose.material.icons.automirrored.outlined.Send
import androidx.compose.material3.AlertDialog
import androidx.compose.material3.CircularProgressIndicator
import androidx.compose.material3.HorizontalDivider
import androidx.compose.material3.LinearProgressIndicator
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Surface
import androidx.compose.material3.Text
import androidx.compose.material3.TextButton
import androidx.compose.runtime.Composable
import androidx.compose.runtime.CompositionLocalProvider
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.remember
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.ExperimentalComposeUiApi
import androidx.compose.ui.Modifier
import androidx.compose.ui.graphics.StrokeCap
import org.jetbrains.compose.resources.stringResource
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import androidx.compose.ui.window.DialogProperties
import androidx.lifecycle.compose.collectAsStateWithLifecycle
import androidx.navigation.NavController
import az.sifte.core.designsystem.SifteColors
import az.sifte.core.navigation.LoginRoute
import az.sifte.core.navigation.PostDoneRoute
import az.sifte.core.navigation.PostRoute
import az.sifte.core.ui.SifteTopBar
import az.sifte.core.ui.PrimaryButton
import az.sifte.core.ui.RequireSignIn
import org.koin.compose.viewmodel.koinViewModel

/** Key in the SavedStateHandle of the screen below the wizard (same key the other features read). */
private const val REFRESH_KEY = "refresh"

/** PostRoute: "Elan yerləşdir" for signed-in users. */
@Composable
internal fun PostRouteScreen(nav: NavController) {
    Box(Modifier.fillMaxSize().background(SifteColors.Ground)) {
        RequireSignIn(nav, stringResource(Res.string.post_signin_reason)) {
            val vm: PostViewModel = koinViewModel()
            PostWizard(vm, nav)
        }
    }
}

@Composable
@OptIn(ExperimentalComposeUiApi::class)
private fun PostWizard(vm: PostViewModel, nav: NavController) {
    val state by vm.state.collectAsStateWithLifecycle()
    var confirmDiscard by rememberSaveable { mutableStateOf(false) }

    val lang = appLanguage()
    LaunchedEffect(lang) { vm.setLanguage(lang) }

    val done = state.submit as? SubmitState.Done
    LaunchedEffect(done?.listingId) {
        val id = done?.listingId ?: return@LaunchedEffect
        // The listing is live now: the screen under the wizard (feed, profile, …) reloads when the user returns.
        nav.previousBackStackEntry?.savedStateHandle?.set(REFRESH_KEY, nowMillis())
        nav.navigate(PostDoneRoute(id)) { popUpTo<PostRoute> { inclusive = true } }
    }

    fun leave() {
        if (state.draft.isEmpty) nav.popBackStack() else confirmDiscard = true
    }
    fun onBack() {
        if (!vm.back()) leave()
    }
    BackHandler(enabled = done == null) { onBack() }

    Column(Modifier.fillMaxSize().background(SifteColors.Ground).imePadding()) {
        SifteTopBar(title = stringResource(Res.string.post_title), onBack = ::onBack)
        StepHeader(state.step)
        val focusChain = remember(state.step) { FocusChain() }
        Box(Modifier.weight(1f).fillMaxWidth()) {
            CompositionLocalProvider(LocalFocusChain provides focusChain) {
                when (state.step) {
                    1 -> StepCategory(state, vm)
                    2 -> StepPhotos(state, vm)
                    3 -> StepDetails(state, vm)
                    else -> StepPlace(state, vm)
                }
            }
        }
        // While typing, the form gets the whole space above the keyboard; the bar comes back when it closes.
        if (WindowInsets.ime.getBottom(LocalDensity.current) == 0) BottomBar(state, onNext = vm::next)
    }

    when (val submit = state.submit) {
        SubmitState.Creating -> ProgressDialog(stringResource(Res.string.post_sending), null)
        is SubmitState.Uploading -> ProgressDialog(
            stringResource(Res.string.post_uploading, (submit.done + 1).coerceAtMost(submit.total), submit.total),
            if (submit.total > 0) submit.done.toFloat() / submit.total else null,
        )
        is SubmitState.Failed -> SubmitErrorDialog(
            submit = submit,
            onRetry = vm::submit,
            onSkipPhotos = vm::finishWithoutPhotos,
            onDismiss = vm::dismissSubmitError,
            onSignIn = { vm.onSignInRequested(); nav.navigate(LoginRoute) },
        )
        else -> Unit
    }

    if (confirmDiscard) {
        AlertDialog(
            onDismissRequest = { confirmDiscard = false },
            title = { Text(stringResource(Res.string.post_discard_title)) },
            text = { Text(stringResource(Res.string.post_discard_body), style = MaterialTheme.typography.bodyLarge) },
            confirmButton = {
                TextButton(onClick = { confirmDiscard = false; vm.discard(); nav.popBackStack() }) {
                    Text(stringResource(Res.string.post_discard_yes), color = SifteColors.Danger, fontWeight = FontWeight.Bold)
                }
            },
            dismissButton = {
                TextButton(onClick = { confirmDiscard = false }) { Text(stringResource(Res.string.post_discard_no), color = SifteColors.Field) }
            },
        )
    }
}

private val stepNames = listOf(Res.string.post_step_category, Res.string.post_step_photos, Res.string.post_step_details, Res.string.post_step_place)

@Composable
private fun StepHeader(step: Int) {
    Column(Modifier.fillMaxWidth().padding(horizontal = 16.dp).padding(bottom = 8.dp)) {
        Row(verticalAlignment = Alignment.CenterVertically) {
            Text(
                stringResource(Res.string.post_step_of, step, PostUiState.STEPS),
                style = MaterialTheme.typography.bodyMedium,
                color = SifteColors.FieldDark,
            )
            Text(
                " · " + stringResource(stepNames[(step - 1).coerceIn(0, 3)]),
                style = MaterialTheme.typography.bodyMedium,
                color = SifteColors.Muted,
            )
        }
        Spacer(Modifier.size(8.dp))
        LinearProgressIndicator(
            progress = { step.toFloat() / PostUiState.STEPS },
            modifier = Modifier.fillMaxWidth().height(8.dp),
            color = SifteColors.Field,
            trackColor = SifteColors.Line,
            strokeCap = StrokeCap.Round,
        )
    }
}

@Composable
private fun BottomBar(state: PostUiState, onNext: () -> Unit) {
    val hint: String? = when (state.step) {
        1 -> if (state.draft.category == null) stringResource(Res.string.post_hint_category) else null
        2 -> if (state.processingPhotos > 0) stringResource(Res.string.post_hint_processing)
            else if (state.draft.photos.isEmpty()) stringResource(Res.string.post_hint_no_photos) else null
        3 -> if (PostValidation.usesTypes(state.draft) && state.types !is Remote.Ready) null else missingFieldsText(state.detailErrors)
        else -> missingFieldsText(state.placeErrors + state.detailErrors)
    }
    val label = when {
        state.step < PostUiState.STEPS && state.step == 2 && state.draft.photos.isEmpty() -> stringResource(Res.string.post_next_without_photos)
        state.step < PostUiState.STEPS -> stringResource(Res.string.post_next)
        (state.submit as? SubmitState.Failed)?.listingId != null -> stringResource(Res.string.post_retry_photos)
        else -> stringResource(Res.string.post_submit)
    }
    Surface(color = MaterialTheme.colorScheme.surface, shadowElevation = 8.dp) {
        Column(Modifier.fillMaxWidth().navigationBarsPadding().padding(horizontal = 16.dp, vertical = 12.dp)) {
            if (hint != null) {
                Text(hint, style = MaterialTheme.typography.bodyLarge, color = SifteColors.Muted, modifier = Modifier.padding(bottom = 8.dp))
            }
            PrimaryButton(
                text = label,
                onClick = onNext,
                enabled = state.canContinue,
                loading = state.busy,
                icon = if (state.step < PostUiState.STEPS) Icons.AutoMirrored.Outlined.ArrowForward else Icons.AutoMirrored.Outlined.Send,
            )
        }
    }
}

/** Not dismissible: leaving mid-upload would lose track of which photos reached the server. */
@Composable
private fun ProgressDialog(text: String, progress: Float?) {
    AlertDialog(
        onDismissRequest = {},
        properties = DialogProperties(dismissOnBackPress = false, dismissOnClickOutside = false),
        icon = { androidx.compose.material3.Icon(Icons.Outlined.CloudUpload, contentDescription = null, tint = SifteColors.Field) },
        title = { Text(text) },
        text = {
            Column(horizontalAlignment = Alignment.CenterHorizontally, modifier = Modifier.fillMaxWidth()) {
                if (progress != null) {
                    LinearProgressIndicator(
                        progress = { progress },
                        modifier = Modifier.fillMaxWidth().height(8.dp),
                        color = SifteColors.Field,
                        trackColor = SifteColors.Line,
                    )
                } else {
                    CircularProgressIndicator(color = SifteColors.Field)
                }
                Spacer(Modifier.size(12.dp))
                Text(stringResource(Res.string.post_keep_open), style = MaterialTheme.typography.bodyLarge, color = SifteColors.Muted)
            }
        },
        confirmButton = {},
    )
}

@Composable
private fun SubmitErrorDialog(
    submit: SubmitState.Failed,
    onRetry: () -> Unit,
    onSkipPhotos: () -> Unit,
    onDismiss: () -> Unit,
    onSignIn: () -> Unit,
) {
    val photosLeft = submit.listingId != null
    AlertDialog(
        onDismissRequest = if (photosLeft) ({}) else onDismiss,
        properties = DialogProperties(dismissOnBackPress = !photosLeft, dismissOnClickOutside = !photosLeft),
        title = { Text(stringResource(if (photosLeft) Res.string.post_photos_failed_title else Res.string.post_failed_title)) },
        text = {
            Column {
                Text(stringResource(submit.error.message), style = MaterialTheme.typography.bodyLarge)
                if (photosLeft) {
                    Spacer(Modifier.size(8.dp))
                    HorizontalDivider(color = SifteColors.Line)
                    Spacer(Modifier.size(8.dp))
                    Text(stringResource(Res.string.post_photos_failed_body), style = MaterialTheme.typography.bodyLarge, color = SifteColors.Muted)
                }
            }
        },
        confirmButton = {
            if (submit.error == PostError.SignedOut) {
                TextButton(onClick = onSignIn) { Text(stringResource(Res.string.post_sign_in), color = SifteColors.Field, fontWeight = FontWeight.Bold) }
            } else {
                TextButton(onClick = onRetry) { Text(stringResource(Res.string.post_retry), color = SifteColors.Field, fontWeight = FontWeight.Bold) }
            }
        },
        dismissButton = {
            if (photosLeft) {
                TextButton(onClick = onSkipPhotos) { Text(stringResource(Res.string.post_skip_photos), color = SifteColors.Ink2) }
            } else {
                TextButton(onClick = onDismiss) { Text(stringResource(Res.string.post_close), color = SifteColors.Ink2) }
            }
        },
        shape = RoundedCornerShape(20.dp),
    )
}
