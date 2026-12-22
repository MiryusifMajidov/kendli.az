package az.sifte.feature.post

import az.sifte.core.ui.rememberCamera
import az.sifte.core.ui.rememberPhotoPicker
import az.sifte.feature.post.res.*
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
import org.jetbrains.compose.resources.stringResource
import androidx.compose.ui.unit.dp
import az.sifte.core.designsystem.SifteColors
import az.sifte.core.ui.Badge
import az.sifte.core.ui.PrimaryButton
import az.sifte.core.ui.SecondaryButton
import coil3.compose.AsyncImage

/** Step 2: up to 10 photos from the gallery or the camera, reordered with left/right buttons. */
@Composable
internal fun StepPhotos(state: PostUiState, vm: PostViewModel) {
    val photos = state.draft.photos
    val room = PostLimits.MAX_PHOTOS - photos.size - state.processingPhotos
    var askCamera by rememberSaveable { mutableStateOf(false) }
    var cameraProblem by rememberSaveable { mutableStateOf(false) }

    val pick = rememberPhotoPicker(vm::addPhotos)
    val camera = rememberCamera(CAMERA_OWNER, onTaken = { vm.addPhotos(listOf(it)) }, onProblem = { cameraProblem = true })

    fun onCameraClick() {
        cameraProblem = false
        if (camera.allowed()) camera.open() else askCamera = true
    }

    Column(Modifier.fillMaxSize().verticalScroll(rememberScrollState()).padding(16.dp)) {
        Text(stringResource(Res.string.post_photos_title), style = MaterialTheme.typography.titleLarge, color = SifteColors.Ink)
        Spacer(Modifier.size(4.dp))
        HelpText(stringResource(Res.string.post_photos_count, photos.size, PostLimits.MAX_PHOTOS))
        Spacer(Modifier.size(12.dp))
        NoteCard(stringResource(Res.string.post_photos_tip), Icons.Outlined.LightMode)
        Spacer(Modifier.size(16.dp))

        Column(Modifier.fillMaxWidth(), verticalArrangement = Arrangement.spacedBy(12.dp)) {
            SecondaryButton(
                text = stringResource(Res.string.post_photos_gallery),
                onClick = { pick(room) },
                enabled = room > 0,
                icon = Icons.Outlined.PhotoLibrary,
                modifier = Modifier.fillMaxWidth(),
            )
            SecondaryButton(
                text = stringResource(Res.string.post_photos_camera),
                onClick = ::onCameraClick,
                enabled = room > 0,
                icon = Icons.Outlined.PhotoCamera,
                modifier = Modifier.fillMaxWidth(),
            )
        }
        if (room <= 0) {
            Spacer(Modifier.size(8.dp))
            HelpText(stringResource(Res.string.post_photos_full, PostLimits.MAX_PHOTOS))
        }
        if (state.photoFailed) {
            Spacer(Modifier.size(8.dp))
            InlineError(stringResource(Res.string.post_photos_failed))
        }
        if (cameraProblem) {
            Spacer(Modifier.size(8.dp))
            InlineError(stringResource(Res.string.post_photos_camera_problem))
        }
        Spacer(Modifier.size(16.dp))

        val tiles: List<DraftPhoto?> = photos + List(state.processingPhotos) { null }
        if (tiles.isEmpty()) {
            HelpText(stringResource(Res.string.post_photos_empty))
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
            title = { Text(stringResource(Res.string.post_camera_why_title)) },
            text = { Text(stringResource(Res.string.post_camera_why_body), style = MaterialTheme.typography.bodyLarge) },
            confirmButton = {
                TextButton(onClick = { askCamera = false; camera.askPermission() }) {
                    Text(stringResource(Res.string.post_allow), color = SifteColors.Field)
                }
            },
            dismissButton = {
                TextButton(onClick = { askCamera = false }) { Text(stringResource(Res.string.post_not_now), color = SifteColors.Ink2) }
            },
        )
    }
}

@Composable
private fun PhotoTile(photo: DraftPhoto, index: Int, count: Int, vm: PostViewModel) {
    Column {
        Box(Modifier.fillMaxWidth().aspectRatio(1f).clip(RoundedCornerShape(16.dp)).background(SifteColors.Line)) {
            AsyncImage(
                model = "file://${photo.path}",
                contentDescription = stringResource(Res.string.post_photo_n, index + 1),
                contentScale = ContentScale.Crop,
                modifier = Modifier.fillMaxSize(),
            )
            if (index == 0) {
                Badge(stringResource(Res.string.post_photo_main), SifteColors.Field, modifier = Modifier.align(Alignment.TopStart).padding(8.dp))
            }
        }
        Row(Modifier.fillMaxWidth().padding(top = 6.dp), horizontalArrangement = Arrangement.SpaceBetween) {
            TileButton(Icons.AutoMirrored.Outlined.ArrowBack, stringResource(Res.string.post_photo_left), enabled = index > 0) { vm.movePhoto(photo.id, -1) }
            TileButton(Icons.Outlined.Delete, stringResource(Res.string.post_photo_remove), enabled = true, danger = true) { vm.removePhoto(photo.id) }
            TileButton(Icons.AutoMirrored.Outlined.ArrowForward, stringResource(Res.string.post_photo_right), enabled = index < count - 1) { vm.movePhoto(photo.id, 1) }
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
            contentColor = if (danger) SifteColors.Danger else SifteColors.Ink,
            disabledContainerColor = SifteColors.Ground,
            disabledContentColor = SifteColors.Line,
        ),
    ) { Icon(icon, contentDescription = description) }
}

@Composable
private fun ProcessingTile() {
    Box(
        Modifier.fillMaxWidth().aspectRatio(1f).clip(RoundedCornerShape(16.dp)).background(SifteColors.FieldSoft),
        contentAlignment = Alignment.Center,
    ) {
        Column(horizontalAlignment = Alignment.CenterHorizontally) {
            CircularProgressIndicator(color = SifteColors.Field)
            Spacer(Modifier.size(8.dp))
            Text(stringResource(Res.string.post_photo_preparing), color = SifteColors.FieldDark, style = MaterialTheme.typography.bodyMedium)
        }
    }
}
