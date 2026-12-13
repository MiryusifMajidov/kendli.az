package az.kendli.feature.post

import android.Manifest
import android.content.ActivityNotFoundException
import android.content.Context
import android.content.pm.PackageManager
import android.net.Uri
import android.os.Build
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
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.verticalScroll
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.automirrored.outlined.ArrowBack
import androidx.compose.material.icons.automirrored.outlined.ArrowForward
import androidx.compose.material.icons.outlined.Delete
import androidx.compose.material.icons.outlined.LightMode
import androidx.compose.material.icons.outlined.PhotoCamera
import androidx.compose.material.icons.outlined.PhotoLibrary
import androidx.compose.material3.AlertDialog
import androidx.compose.material3.CircularProgressIndicator
import androidx.compose.material3.FilledIconButton
import androidx.compose.material3.Icon
import androidx.compose.material3.IconButtonDefaults
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Text
import androidx.compose.material3.TextButton
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.layout.ContentScale
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.unit.dp
import androidx.core.content.ContextCompat
import androidx.core.content.FileProvider
import az.kendli.core.designsystem.KendliColors
import az.kendli.core.ui.Badge
import az.kendli.core.ui.PrimaryButton
import az.kendli.core.ui.SecondaryButton
import coil3.compose.AsyncImage
import java.io.File

/** Step 2: up to 10 photos from the gallery or the camera, reordered with left/right buttons. */
@Composable
internal fun StepPhotos(state: PostUiState, vm: PostViewModel) {
    val context = LocalContext.current
    val photos = state.draft.photos
    val room = PostLimits.MAX_PHOTOS - photos.size - state.processingPhotos
    var pendingCamera by rememberSaveable { mutableStateOf<String?>(null) }
    var askCamera by rememberSaveable { mutableStateOf(false) }
    var cameraProblem by rememberSaveable { mutableStateOf(false) }

    val pickMany = rememberLauncherForActivityResult(ActivityResultContracts.PickMultipleVisualMedia(room.coerceIn(2, PostLimits.MAX_PHOTOS))) { uris ->
        vm.addPhotos(uris)
    }
    val pickOne = rememberLauncherForActivityResult(ActivityResultContracts.PickVisualMedia()) { uri ->
        if (uri != null) vm.addPhotos(listOf(uri))
    }
    val takePicture = rememberLauncherForActivityResult(ActivityResultContracts.TakePicture()) { saved ->
        val path = pendingCamera ?: return@rememberLauncherForActivityResult
        pendingCamera = null
        val file = File(path)
        vm.onCameraResult(file, Uri.fromFile(file), saved)
    }

    fun openCamera() {
        val file = vm.newCameraFile() ?: run { cameraProblem = true; return }
        val uri = runCatching { FileProvider.getUriForFile(context, context.packageName + ".post.fileprovider", file) }.getOrNull()
            ?: run { cameraProblem = true; return }
        pendingCamera = file.absolutePath
        try {
            takePicture.launch(uri)
        } catch (_: ActivityNotFoundException) {
            pendingCamera = null
            cameraProblem = true
        }
    }

    val cameraPermission = rememberLauncherForActivityResult(ActivityResultContracts.RequestPermission()) { granted ->
        if (granted) openCamera() else cameraProblem = true
    }

    fun onCameraClick() {
        if (cameraPermissionNeeded(context)) askCamera = true else openCamera()
    }

    Column(Modifier.fillMaxSize().verticalScroll(rememberScrollState()).padding(16.dp)) {
        Text(stringResource(R.string.post_photos_title), style = MaterialTheme.typography.titleLarge, color = KendliColors.Ink)
        Spacer(Modifier.size(4.dp))
        HelpText(stringResource(R.string.post_photos_count, photos.size, PostLimits.MAX_PHOTOS))
        Spacer(Modifier.size(12.dp))
        NoteCard(stringResource(R.string.post_photos_tip), Icons.Outlined.LightMode)
        Spacer(Modifier.size(16.dp))

        Column(Modifier.fillMaxWidth(), verticalArrangement = Arrangement.spacedBy(12.dp)) {
            SecondaryButton(
                text = stringResource(R.string.post_photos_gallery),
                onClick = {
                    val request = PickVisualMediaRequest(ActivityResultContracts.PickVisualMedia.ImageOnly)
                    if (room > 1) pickMany.launch(request) else pickOne.launch(request)
                },
                enabled = room > 0,
                icon = Icons.Outlined.PhotoLibrary,
                modifier = Modifier.fillMaxWidth(),
            )
            SecondaryButton(
                text = stringResource(R.string.post_photos_camera),
                onClick = ::onCameraClick,
                enabled = room > 0,
                icon = Icons.Outlined.PhotoCamera,
                modifier = Modifier.fillMaxWidth(),
            )
        }
        if (room <= 0) {
            Spacer(Modifier.size(8.dp))
            HelpText(stringResource(R.string.post_photos_full, PostLimits.MAX_PHOTOS))
        }
        if (state.photoFailed) {
            Spacer(Modifier.size(8.dp))
            InlineError(stringResource(R.string.post_photos_failed))
        }
        if (cameraProblem) {
            Spacer(Modifier.size(8.dp))
            InlineError(stringResource(R.string.post_photos_camera_problem))
        }
        Spacer(Modifier.size(16.dp))

        val tiles: List<DraftPhoto?> = photos + List(state.processingPhotos) { null }
        if (tiles.isEmpty()) {
            HelpText(stringResource(R.string.post_photos_empty))
        }
        tiles.chunked(2).forEachIndexed { rowIndex, row ->
            Row(Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.spacedBy(12.dp)) {
                row.forEachIndexed { col, photo ->
                    val index = rowIndex * 2 + col
                    Box(Modifier.weight(1f)) {
                        if (photo == null) ProcessingTile() else PhotoTile(photo, index, photos.size, vm)
                    }
                }
                if (row.size == 1) Spacer(Modifier.weight(1f))
            }
            Spacer(Modifier.size(12.dp))
        }
    }

    if (askCamera) {
        AlertDialog(
            onDismissRequest = { askCamera = false },
            title = { Text(stringResource(R.string.post_camera_why_title)) },
            text = { Text(stringResource(R.string.post_camera_why_body), style = MaterialTheme.typography.bodyLarge) },
            confirmButton = {
                TextButton(onClick = { askCamera = false; cameraPermission.launch(Manifest.permission.CAMERA) }) {
                    Text(stringResource(R.string.post_allow), color = KendliColors.Field)
                }
            },
            dismissButton = {
                TextButton(onClick = { askCamera = false }) { Text(stringResource(R.string.post_not_now), color = KendliColors.Ink2) }
            },
        )
    }
}

@Composable
private fun PhotoTile(photo: DraftPhoto, index: Int, count: Int, vm: PostViewModel) {
    Column {
        Box(Modifier.fillMaxWidth().aspectRatio(1f).clip(RoundedCornerShape(16.dp)).background(KendliColors.Line)) {
            AsyncImage(
                model = Uri.fromFile(File(photo.path)),
                contentDescription = stringResource(R.string.post_photo_n, index + 1),
                contentScale = ContentScale.Crop,
                modifier = Modifier.fillMaxSize(),
            )
            if (index == 0) {
                Badge(stringResource(R.string.post_photo_main), KendliColors.Field, modifier = Modifier.align(Alignment.TopStart).padding(8.dp))
            }
        }
        Row(Modifier.fillMaxWidth().padding(top = 6.dp), horizontalArrangement = Arrangement.SpaceBetween) {
            TileButton(Icons.AutoMirrored.Outlined.ArrowBack, stringResource(R.string.post_photo_left), enabled = index > 0) { vm.movePhoto(photo.id, -1) }
            TileButton(Icons.Outlined.Delete, stringResource(R.string.post_photo_remove), enabled = true, danger = true) { vm.removePhoto(photo.id) }
            TileButton(Icons.AutoMirrored.Outlined.ArrowForward, stringResource(R.string.post_photo_right), enabled = index < count - 1) { vm.movePhoto(photo.id, 1) }
        }
    }
}

@Composable
private fun TileButton(icon: androidx.compose.ui.graphics.vector.ImageVector, description: String, enabled: Boolean, danger: Boolean = false, onClick: () -> Unit) {
    FilledIconButton(
        onClick = onClick,
        enabled = enabled,
        modifier = Modifier.size(48.dp),
        shape = CircleShape,
        colors = IconButtonDefaults.filledIconButtonColors(
            containerColor = MaterialTheme.colorScheme.surface,
            contentColor = if (danger) KendliColors.Danger else KendliColors.Ink,
            disabledContainerColor = KendliColors.Ground,
            disabledContentColor = KendliColors.Line,
        ),
    ) { Icon(icon, contentDescription = description) }
}

@Composable
private fun ProcessingTile() {
    Box(
        Modifier.fillMaxWidth().aspectRatio(1f).clip(RoundedCornerShape(16.dp)).background(KendliColors.FieldSoft),
        contentAlignment = Alignment.Center,
    ) {
        Column(horizontalAlignment = Alignment.CenterHorizontally) {
            CircularProgressIndicator(color = KendliColors.Field)
            Spacer(Modifier.size(8.dp))
            Text(stringResource(R.string.post_photo_preparing), color = KendliColors.FieldDark, style = MaterialTheme.typography.bodyMedium)
        }
    }
}

/**
 * TakePicture needs the CAMERA permission only when the merged app manifest declares it (another
 * feature may). Without the declaration the camera app takes the picture on its own.
 */
private fun cameraPermissionNeeded(context: Context): Boolean {
    if (ContextCompat.checkSelfPermission(context, Manifest.permission.CAMERA) == PackageManager.PERMISSION_GRANTED) return false
    val requested = runCatching {
        val info = if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU) {
            context.packageManager.getPackageInfo(context.packageName, PackageManager.PackageInfoFlags.of(PackageManager.GET_PERMISSIONS.toLong()))
        } else {
            @Suppress("DEPRECATION")
            context.packageManager.getPackageInfo(context.packageName, PackageManager.GET_PERMISSIONS)
        }
        info.requestedPermissions?.toList().orEmpty()
    }.getOrDefault(emptyList())
    return Manifest.permission.CAMERA in requested
}
