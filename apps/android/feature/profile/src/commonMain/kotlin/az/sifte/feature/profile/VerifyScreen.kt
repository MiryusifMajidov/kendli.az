package az.sifte.feature.profile

import az.sifte.core.ui.CameraProblem
import az.sifte.core.ui.PhotoFiles
import az.sifte.core.ui.cameraDir
import az.sifte.core.ui.clearFiles
import az.sifte.core.ui.rememberCamera
import az.sifte.core.ui.rememberPhotoPicker
import kotlinx.io.IOException
import org.koin.compose.koinInject
import az.sifte.feature.profile.res.*
import androidx.compose.foundation.background
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.aspectRatio
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.verticalScroll
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.outlined.Badge
import androidx.compose.material.icons.outlined.CheckCircle
import androidx.compose.material.icons.outlined.ErrorOutline
import androidx.compose.material.icons.outlined.Face
import androidx.compose.material.icons.outlined.HourglassTop
import androidx.compose.material.icons.outlined.PhotoCamera
import androidx.compose.material.icons.outlined.PhotoLibrary
import androidx.compose.material.icons.outlined.RadioButtonUnchecked
import androidx.compose.material.icons.outlined.Shield
import androidx.compose.material.icons.outlined.Verified
import androidx.compose.material3.Icon
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.graphics.vector.ImageVector
import androidx.compose.ui.layout.ContentScale
import org.jetbrains.compose.resources.stringResource
import androidx.compose.ui.semantics.clearAndSetSemantics
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import androidx.lifecycle.compose.collectAsStateWithLifecycle
import androidx.navigation.NavController
import az.sifte.core.designsystem.SifteColors
import az.sifte.core.ui.ErrorState
import az.sifte.core.ui.SifteTopBar
import az.sifte.core.ui.LoadingState
import az.sifte.core.ui.PrimaryButton
import az.sifte.core.ui.SecondaryButton
import coil3.compose.AsyncImage
import org.koin.compose.viewmodel.koinViewModel

@Composable
fun VerifyScreen(nav: NavController) {
    val vm: VerifyViewModel = koinViewModel()
    val state by vm.state.collectAsStateWithLifecycle()

    Column(Modifier.fillMaxSize().background(SifteColors.Ground)) {
        SifteTopBar(title = stringResource(Res.string.profile_verify_title), onBack = { nav.popBackStack() })
        val status = state.status
        when {
            state.loading && status == null -> LoadingState()
            status == null -> ErrorState(onRetry = vm::load)
            else -> VerifyContent(state, status, vm, onClose = { nav.popBackStack() })
        }
    }
}

@Composable
private fun VerifyContent(state: VerifyUiState, status: VerificationStatus, vm: VerifyViewModel, onClose: () -> Unit) {
    val files: PhotoFiles = koinInject()
    Column(
        Modifier.fillMaxSize().verticalScroll(rememberScrollState()).padding(horizontal = 16.dp, vertical = 8.dp),
        verticalArrangement = Arrangement.spacedBy(14.dp),
    ) {
        Row(verticalAlignment = Alignment.CenterVertically) {
            Icon(Icons.Outlined.Verified, contentDescription = null, tint = SifteColors.Verify, modifier = Modifier.size(32.dp))
            Spacer(Modifier.width(10.dp))
            Text(stringResource(Res.string.profile_verify_intro), style = MaterialTheme.typography.bodyLarge, color = SifteColors.Ink2)
        }

        ProfileCard {
            Text(stringResource(Res.string.profile_verify_conditions), style = MaterialTheme.typography.titleMedium)
            Spacer(Modifier.height(6.dp))
            Condition(stringResource(Res.string.profile_verify_cond_account), accountConditionMet(status))
            Condition(stringResource(Res.string.profile_verify_cond_age), trustConditionMet(status))
            Condition(stringResource(Res.string.profile_verify_cond_id), idConditionMet(status))
        }

        when (state.phase) {
            VerifyPhase.Approved -> PhaseBox(Icons.Outlined.Verified, stringResource(Res.string.profile_verify_approved), stringResource(Res.string.profile_verify_approved_body), SifteColors.Verify) {
                PrimaryButton(stringResource(Res.string.profile_done), onClick = onClose)
            }
            VerifyPhase.Pending -> PhaseBox(Icons.Outlined.HourglassTop, stringResource(Res.string.profile_verify_pending), stringResource(Res.string.profile_verify_pending_body), SifteColors.Field) {
                PrimaryButton(stringResource(Res.string.profile_done), onClick = onClose)
            }
            else -> {
                if (state.phase == VerifyPhase.Rejected) {
                    NoteBox(
                        text = status.latest?.reason?.let { stringResource(Res.string.profile_verify_rejected_reason, it) }
                            ?: stringResource(Res.string.profile_verify_rejected),
                        icon = Icons.Outlined.ErrorOutline,
                        background = SifteColors.Danger.copy(alpha = 0.08f),
                        tint = SifteColors.Danger,
                    )
                }
                if (!state.eligible) {
                    NoteBox(stringResource(Res.string.profile_verify_not_yet), Icons.Outlined.HourglassTop, SifteColors.Wheat.copy(alpha = 0.25f), SifteColors.Ink)
                }
                PhotoSlot(
                    which = VerifyPhoto.Front,
                    title = stringResource(Res.string.profile_verify_front),
                    hint = stringResource(Res.string.profile_verify_front_hint),
                    icon = Icons.Outlined.Badge,
                    uri = state.frontUri,
                    enabled = state.eligible && !state.submitting,
                    onPicked = { vm.setPhoto(VerifyPhoto.Front, it) },
                )
                PhotoSlot(
                    which = VerifyPhoto.Selfie,
                    title = stringResource(Res.string.profile_verify_selfie),
                    hint = stringResource(Res.string.profile_verify_selfie_hint),
                    icon = Icons.Outlined.Face,
                    uri = state.selfieUri,
                    enabled = state.eligible && !state.submitting,
                    onPicked = { vm.setPhoto(VerifyPhoto.Selfie, it) },
                )
                NoteBox(stringResource(Res.string.profile_verify_privacy), Icons.Outlined.Shield)
                state.error?.let { Text(stringResource(it.messageRes()), color = SifteColors.Danger, style = MaterialTheme.typography.bodyLarge) }
                PrimaryButton(
                    stringResource(Res.string.profile_verify_submit),
                    onClick = {
                        vm.submit(
                            readJpeg = { files.jpeg(it, maxSide = 2000) ?: throw IOException("unreadable") },
                            onUploaded = { clearFiles(files.cameraDir(CAMERA_OWNER)) },
                        )
                    },
                    enabled = state.canSubmit,
                    loading = state.submitting,
                )
            }
        }
        Spacer(Modifier.height(16.dp))
    }
}

@Composable
private fun Condition(label: String, done: Boolean) {
    val stateText = stringResource(if (done) Res.string.profile_verify_done_label else Res.string.profile_verify_todo_label)
    Row(
        Modifier.fillMaxWidth().padding(vertical = 6.dp).clearAndSetSemantics { contentDescription = "$label: $stateText" },
        verticalAlignment = Alignment.CenterVertically,
    ) {
        Icon(
            if (done) Icons.Outlined.CheckCircle else Icons.Outlined.RadioButtonUnchecked,
            contentDescription = null,
            tint = if (done) SifteColors.Field else SifteColors.Muted,
            modifier = Modifier.size(26.dp),
        )
        Spacer(Modifier.width(10.dp))
        Text(label, style = MaterialTheme.typography.bodyLarge, modifier = Modifier.weight(1f))
        Text(stateText, style = MaterialTheme.typography.labelLarge, color = if (done) SifteColors.Field else SifteColors.Muted)
    }
}

@Composable
private fun PhaseBox(icon: ImageVector, title: String, body: String, tint: androidx.compose.ui.graphics.Color, action: @Composable () -> Unit) {
    ProfileCard {
        Column(Modifier.fillMaxWidth(), horizontalAlignment = Alignment.CenterHorizontally) {
            Icon(icon, contentDescription = null, tint = tint, modifier = Modifier.size(56.dp))
            Spacer(Modifier.height(8.dp))
            Text(title, style = MaterialTheme.typography.titleLarge, textAlign = TextAlign.Center)
            Spacer(Modifier.height(4.dp))
            Text(body, style = MaterialTheme.typography.bodyLarge, color = SifteColors.Ink2, textAlign = TextAlign.Center)
            Spacer(Modifier.height(16.dp))
            action()
        }
    }
}

/** Keeps the ID photos apart from other features' camera shots. */
private const val CAMERA_OWNER = "verify"

/** One photo: preview, "Şəkil çək" (camera, after a plain-words permission note) and "Qalereyadan seç". */
@Composable
private fun PhotoSlot(
    which: VerifyPhoto,
    title: String,
    hint: String,
    icon: ImageVector,
    uri: String?,
    enabled: Boolean,
    onPicked: (String) -> Unit,
) {
    var explainCamera by rememberSaveable(which) { mutableStateOf(false) }
    var cameraDenied by rememberSaveable(which) { mutableStateOf(false) }
    val camera = rememberCamera(CAMERA_OWNER, onTaken = { cameraDenied = false; onPicked(it) }, onProblem = { cameraDenied = it == CameraProblem.Denied })
    val pickImage = rememberPhotoPicker { picked -> picked.firstOrNull()?.let(onPicked) }

    ProfileCard {
        Row(verticalAlignment = Alignment.CenterVertically) {
            Icon(icon, contentDescription = null, tint = SifteColors.Field, modifier = Modifier.size(26.dp))
            Spacer(Modifier.width(8.dp))
            Text(title, style = MaterialTheme.typography.titleMedium, modifier = Modifier.weight(1f))
            if (uri != null) Icon(Icons.Outlined.CheckCircle, contentDescription = stringResource(Res.string.profile_verify_photo_ready), tint = SifteColors.Field)
        }
        Text(hint, style = MaterialTheme.typography.bodyLarge, fontSize = 16.sp, color = SifteColors.Ink2, modifier = Modifier.padding(top = 4.dp))
        if (uri != null) {
            Spacer(Modifier.height(10.dp))
            Box(Modifier.fillMaxWidth().aspectRatio(4f / 3f).clip(RoundedCornerShape(12.dp)).background(SifteColors.Line)) {
                AsyncImage(model = uri, contentDescription = title, contentScale = ContentScale.Crop, modifier = Modifier.fillMaxSize())
            }
        }
        if (cameraDenied) {
            Text(stringResource(Res.string.profile_camera_denied), color = SifteColors.Danger, style = MaterialTheme.typography.bodyLarge, fontSize = 16.sp, modifier = Modifier.padding(top = 6.dp))
        }
        Spacer(Modifier.height(10.dp))
        Row(horizontalArrangement = Arrangement.spacedBy(10.dp)) {
            SecondaryButton(
                stringResource(Res.string.profile_take_photo),
                onClick = { if (camera.allowed()) camera.open() else explainCamera = true },
                enabled = enabled,
                icon = Icons.Outlined.PhotoCamera,
                modifier = Modifier.weight(1f),
            )
            SecondaryButton(
                stringResource(Res.string.profile_pick_photo),
                onClick = { pickImage(1) },
                enabled = enabled,
                icon = Icons.Outlined.PhotoLibrary,
                modifier = Modifier.weight(1f),
            )
        }
    }

    if (explainCamera) {
        ConfirmDialog(
            title = stringResource(Res.string.profile_camera_why_title),
            body = stringResource(Res.string.profile_camera_why_body),
            confirmText = stringResource(Res.string.profile_continue),
            onConfirm = { explainCamera = false; camera.askPermission() },
            onDismiss = { explainCamera = false },
        )
    }
}

