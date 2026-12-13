package az.kendli.feature.profile

import android.Manifest
import android.content.pm.PackageManager
import android.net.Uri
import androidx.activity.compose.rememberLauncherForActivityResult
import androidx.activity.result.PickVisualMediaRequest
import androidx.activity.result.contract.ActivityResultContracts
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
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.semantics.clearAndSetSemantics
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import androidx.core.content.ContextCompat
import androidx.lifecycle.compose.collectAsStateWithLifecycle
import androidx.navigation.NavController
import az.kendli.core.designsystem.KendliColors
import az.kendli.core.ui.ErrorState
import az.kendli.core.ui.KendliTopBar
import az.kendli.core.ui.LoadingState
import az.kendli.core.ui.PrimaryButton
import az.kendli.core.ui.SecondaryButton
import coil3.compose.AsyncImage
import org.koin.compose.viewmodel.koinViewModel

@Composable
fun VerifyScreen(nav: NavController) {
    val vm: VerifyViewModel = koinViewModel()
    val state by vm.state.collectAsStateWithLifecycle()

    Column(Modifier.fillMaxSize().background(KendliColors.Ground)) {
        KendliTopBar(title = stringResource(R.string.profile_verify_title), onBack = { nav.popBackStack() })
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
    val context = LocalContext.current
    Column(
        Modifier.fillMaxSize().verticalScroll(rememberScrollState()).padding(horizontal = 16.dp, vertical = 8.dp),
        verticalArrangement = Arrangement.spacedBy(14.dp),
    ) {
        Row(verticalAlignment = Alignment.CenterVertically) {
            Icon(Icons.Outlined.Verified, contentDescription = null, tint = KendliColors.Verify, modifier = Modifier.size(32.dp))
            Spacer(Modifier.width(10.dp))
            Text(stringResource(R.string.profile_verify_intro), style = MaterialTheme.typography.bodyLarge, color = KendliColors.Ink2)
        }

        ProfileCard {
            Text(stringResource(R.string.profile_verify_conditions), style = MaterialTheme.typography.titleMedium)
            Spacer(Modifier.height(6.dp))
            Condition(stringResource(R.string.profile_verify_cond_phone), status.eligibility.phoneVerified)
            Condition(stringResource(R.string.profile_verify_cond_age), status.eligibility.accountAgeOk)
            Condition(stringResource(R.string.profile_verify_cond_reports), status.eligibility.noUpheldReports)
        }

        when (state.phase) {
            VerifyPhase.Approved -> PhaseBox(Icons.Outlined.Verified, stringResource(R.string.profile_verify_approved), stringResource(R.string.profile_verify_approved_body), KendliColors.Verify) {
                PrimaryButton(stringResource(R.string.profile_done), onClick = onClose)
            }
            VerifyPhase.Pending -> PhaseBox(Icons.Outlined.HourglassTop, stringResource(R.string.profile_verify_pending), stringResource(R.string.profile_verify_pending_body), KendliColors.Field) {
                PrimaryButton(stringResource(R.string.profile_done), onClick = onClose)
            }
            else -> {
                if (state.phase == VerifyPhase.Rejected) {
                    NoteBox(
                        text = status.latest?.reason?.let { stringResource(R.string.profile_verify_rejected_reason, it) }
                            ?: stringResource(R.string.profile_verify_rejected),
                        icon = Icons.Outlined.ErrorOutline,
                        background = KendliColors.Danger.copy(alpha = 0.08f),
                        tint = KendliColors.Danger,
                    )
                }
                if (!state.eligible) {
                    NoteBox(stringResource(R.string.profile_verify_not_yet), Icons.Outlined.HourglassTop, KendliColors.Wheat.copy(alpha = 0.25f), KendliColors.Ink)
                }
                PhotoSlot(
                    which = VerifyPhoto.Front,
                    title = stringResource(R.string.profile_verify_front),
                    hint = stringResource(R.string.profile_verify_front_hint),
                    icon = Icons.Outlined.Badge,
                    uri = state.frontUri,
                    enabled = state.eligible && !state.submitting,
                    onPicked = { vm.setPhoto(VerifyPhoto.Front, it) },
                )
                PhotoSlot(
                    which = VerifyPhoto.Selfie,
                    title = stringResource(R.string.profile_verify_selfie),
                    hint = stringResource(R.string.profile_verify_selfie_hint),
                    icon = Icons.Outlined.Face,
                    uri = state.selfieUri,
                    enabled = state.eligible && !state.submitting,
                    onPicked = { vm.setPhoto(VerifyPhoto.Selfie, it) },
                )
                NoteBox(stringResource(R.string.profile_verify_privacy), Icons.Outlined.Shield)
                state.error?.let { Text(stringResource(it.messageRes()), color = KendliColors.Danger, style = MaterialTheme.typography.bodyLarge) }
                PrimaryButton(
                    stringResource(R.string.profile_verify_submit),
                    onClick = {
                        vm.submit(
                            readJpeg = { ImageFiles.readJpeg(context, Uri.parse(it)) },
                            onUploaded = { ImageFiles.clearCameraFiles(context) },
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
    val stateText = stringResource(if (done) R.string.profile_verify_done_label else R.string.profile_verify_todo_label)
    Row(
        Modifier.fillMaxWidth().padding(vertical = 6.dp).clearAndSetSemantics { contentDescription = "$label: $stateText" },
        verticalAlignment = Alignment.CenterVertically,
    ) {
        Icon(
            if (done) Icons.Outlined.CheckCircle else Icons.Outlined.RadioButtonUnchecked,
            contentDescription = null,
            tint = if (done) KendliColors.Field else KendliColors.Muted,
            modifier = Modifier.size(26.dp),
        )
        Spacer(Modifier.width(10.dp))
        Text(label, style = MaterialTheme.typography.bodyLarge, modifier = Modifier.weight(1f))
        Text(stateText, style = MaterialTheme.typography.labelLarge, color = if (done) KendliColors.Field else KendliColors.Muted)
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
            Text(body, style = MaterialTheme.typography.bodyLarge, color = KendliColors.Ink2, textAlign = TextAlign.Center)
            Spacer(Modifier.height(16.dp))
            action()
        }
    }
}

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
    val context = LocalContext.current
    var pendingCameraUri by rememberSaveable(which) { mutableStateOf<String?>(null) }
    var explainCamera by rememberSaveable(which) { mutableStateOf(false) }
    var cameraDenied by rememberSaveable(which) { mutableStateOf(false) }

    val takePicture = rememberLauncherForActivityResult(ActivityResultContracts.TakePicture()) { ok ->
        val taken = pendingCameraUri
        if (ok && taken != null) onPicked(taken)
        pendingCameraUri = null
    }
    val launchCamera = {
        val target = ImageFiles.newCameraUri(context, which.name.lowercase())
        pendingCameraUri = target.toString()
        runCatching { takePicture.launch(target) }
        Unit
    }
    val askCamera = rememberLauncherForActivityResult(ActivityResultContracts.RequestPermission()) { granted ->
        cameraDenied = !granted
        if (granted) launchCamera()
    }
    val pickImage = rememberLauncherForActivityResult(ActivityResultContracts.PickVisualMedia()) { picked ->
        if (picked != null) onPicked(picked.toString())
    }

    ProfileCard {
        Row(verticalAlignment = Alignment.CenterVertically) {
            Icon(icon, contentDescription = null, tint = KendliColors.Field, modifier = Modifier.size(26.dp))
            Spacer(Modifier.width(8.dp))
            Text(title, style = MaterialTheme.typography.titleMedium, modifier = Modifier.weight(1f))
            if (uri != null) Icon(Icons.Outlined.CheckCircle, contentDescription = stringResource(R.string.profile_verify_photo_ready), tint = KendliColors.Field)
        }
        Text(hint, style = MaterialTheme.typography.bodyLarge, fontSize = 16.sp, color = KendliColors.Ink2, modifier = Modifier.padding(top = 4.dp))
        if (uri != null) {
            Spacer(Modifier.height(10.dp))
            Box(Modifier.fillMaxWidth().aspectRatio(4f / 3f).clip(RoundedCornerShape(12.dp)).background(KendliColors.Line)) {
                AsyncImage(model = Uri.parse(uri), contentDescription = title, contentScale = ContentScale.Crop, modifier = Modifier.fillMaxSize())
            }
        }
        if (cameraDenied) {
            Text(stringResource(R.string.profile_camera_denied), color = KendliColors.Danger, style = MaterialTheme.typography.bodyLarge, fontSize = 16.sp, modifier = Modifier.padding(top = 6.dp))
        }
        Spacer(Modifier.height(10.dp))
        Row(horizontalArrangement = Arrangement.spacedBy(10.dp)) {
            SecondaryButton(
                stringResource(R.string.profile_take_photo),
                onClick = {
                    val granted = ContextCompat.checkSelfPermission(context, Manifest.permission.CAMERA) == PackageManager.PERMISSION_GRANTED
                    if (granted) launchCamera()
                    explainCamera = !granted
                },
                enabled = enabled,
                icon = Icons.Outlined.PhotoCamera,
                modifier = Modifier.weight(1f),
            )
            SecondaryButton(
                stringResource(R.string.profile_pick_photo),
                onClick = { pickImage.launch(PickVisualMediaRequest(ActivityResultContracts.PickVisualMedia.ImageOnly)) },
                enabled = enabled,
                icon = Icons.Outlined.PhotoLibrary,
                modifier = Modifier.weight(1f),
            )
        }
    }

    if (explainCamera) {
        ConfirmDialog(
            title = stringResource(R.string.profile_camera_why_title),
            body = stringResource(R.string.profile_camera_why_body),
            confirmText = stringResource(R.string.profile_continue),
            onConfirm = { explainCamera = false; askCamera.launch(Manifest.permission.CAMERA) },
            onDismiss = { explainCamera = false },
        )
    }
}

