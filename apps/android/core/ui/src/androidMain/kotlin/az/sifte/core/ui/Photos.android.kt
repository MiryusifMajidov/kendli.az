package az.sifte.core.ui

import android.Manifest
import android.content.Context
import android.content.pm.PackageManager
import android.graphics.Bitmap
import android.graphics.BitmapFactory
import android.graphics.Matrix
import android.media.ExifInterface
import android.net.Uri
import androidx.activity.compose.rememberLauncherForActivityResult
import androidx.activity.result.PickVisualMediaRequest
import androidx.activity.result.contract.ActivityResultContracts
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.rememberUpdatedState
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.runtime.setValue
import androidx.compose.ui.platform.LocalContext
import androidx.core.content.ContextCompat
import androidx.core.content.FileProvider
import java.io.ByteArrayOutputStream
import java.io.File
import java.util.UUID
import kotlin.math.max
import kotlin.math.roundToInt
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.withContext
import org.koin.android.ext.koin.androidContext
import org.koin.core.module.Module
import org.koin.dsl.module

private const val MAX_PICKED = 10

@Composable
actual fun rememberPhotoPicker(onPicked: (List<String>) -> Unit): (max: Int) -> Unit {
    val picked by rememberUpdatedState(onPicked)
    val many = rememberLauncherForActivityResult(ActivityResultContracts.PickMultipleVisualMedia(MAX_PICKED)) { uris ->
        if (uris.isNotEmpty()) picked(uris.map { it.toString() })
    }
    val one = rememberLauncherForActivityResult(ActivityResultContracts.PickVisualMedia()) { uri ->
        if (uri != null) picked(listOf(uri.toString()))
    }
    return { max ->
        val request = PickVisualMediaRequest.Builder()
            .setMediaType(ActivityResultContracts.PickVisualMedia.ImageOnly)
            .setMaxItems(max.coerceIn(2, MAX_PICKED))
            .build()
        if (max > 1) many.launch(request) else one.launch(request)
    }
}

/** Shares the camera's target file with the camera app. */
class PhotoFileProvider : FileProvider(R.xml.photo_file_paths)

@Composable
actual fun rememberCamera(owner: String, onTaken: (String) -> Unit, onProblem: (CameraProblem) -> Unit): Camera {
    val context = LocalContext.current
    val taken by rememberUpdatedState(onTaken)
    val problem by rememberUpdatedState(onProblem)
    /** Saved: the system may stop this app while the camera app is open. */
    var pending by rememberSaveable(owner) { mutableStateOf<String?>(null) }

    val takePicture = rememberLauncherForActivityResult(ActivityResultContracts.TakePicture()) { saved ->
        val file = File(pending ?: return@rememberLauncherForActivityResult)
        pending = null
        if (saved && file.length() > 0L) taken(Uri.fromFile(file).toString()) else file.delete()
    }

    fun launch() {
        runCatching {
            val dir = File(context.cacheDir, "camera/$owner").apply { mkdirs() }
            val file = File(dir, "${UUID.randomUUID()}.jpg")
            pending = file.absolutePath
            takePicture.launch(FileProvider.getUriForFile(context, "${context.packageName}.photos", file))
        }.onFailure {
            pending = null
            problem(CameraProblem.Unavailable)
        }
    }

    val permission = rememberLauncherForActivityResult(ActivityResultContracts.RequestPermission()) { granted ->
        if (granted) launch() else problem(CameraProblem.Denied)
    }
    return object : Camera {
        override fun allowed() = ContextCompat.checkSelfPermission(context, Manifest.permission.CAMERA) == PackageManager.PERMISSION_GRANTED
        override fun open() = launch()
        override fun askPermission() = permission.launch(Manifest.permission.CAMERA)
    }
}

internal actual val photoModule: Module = module { single<PhotoFiles> { AndroidPhotoFiles(androidContext()) } }

private class AndroidPhotoFiles(private val context: Context) : PhotoFiles {
    override val cacheDir: String get() = context.cacheDir.absolutePath

    override suspend fun jpeg(photo: String, maxSide: Int): ByteArray? = withContext(Dispatchers.IO) {
        runCatching { read(Uri.parse(photo), maxSide) }.getOrNull()
    }

    private fun read(uri: Uri, maxSide: Int): ByteArray? {
        val resolver = context.contentResolver
        val bounds = BitmapFactory.Options().apply { inJustDecodeBounds = true }
        // With inJustDecodeBounds the decoder returns null and only fills in the size.
        (resolver.openInputStream(uri) ?: return null).use { BitmapFactory.decodeStream(it, null, bounds) }
        if (bounds.outWidth <= 0 || bounds.outHeight <= 0) return null

        val options = BitmapFactory.Options().apply { inSampleSize = sampleSize(bounds.outWidth, bounds.outHeight, maxSide) }
        val decoded = resolver.openInputStream(uri)?.use { BitmapFactory.decodeStream(it, null, options) } ?: return null
        val rotation = resolver.openInputStream(uri)?.use { exifRotation(it) } ?: 0
        val (w, h) = fitInside(decoded.width, decoded.height, maxSide)
        val matrix = Matrix().apply {
            postScale(w.toFloat() / decoded.width, h.toFloat() / decoded.height)
            if (rotation != 0) postRotate(rotation.toFloat())
        }
        val output = if (w == decoded.width && h == decoded.height && rotation == 0) decoded
        else Bitmap.createBitmap(decoded, 0, 0, decoded.width, decoded.height, matrix, true)
        val bytes = ByteArrayOutputStream().use { out ->
            output.compress(Bitmap.CompressFormat.JPEG, JPEG_QUALITY, out)
            out.toByteArray()
        }
        if (output !== decoded) output.recycle()
        decoded.recycle()
        return bytes
    }

    private fun exifRotation(stream: java.io.InputStream): Int = runCatching {
        when (ExifInterface(stream).getAttributeInt(ExifInterface.TAG_ORIENTATION, ExifInterface.ORIENTATION_NORMAL)) {
            ExifInterface.ORIENTATION_ROTATE_90 -> 90
            ExifInterface.ORIENTATION_ROTATE_180 -> 180
            ExifInterface.ORIENTATION_ROTATE_270 -> 270
            else -> 0
        }
    }.getOrDefault(0)
}

/** Largest power-of-two step that still leaves the longest side at or above [maxSide]. */
internal fun sampleSize(width: Int, height: Int, maxSide: Int): Int {
    if (maxSide <= 0) return 1
    var sample = 1
    while (max(width, height) / (sample * 2) >= maxSide) sample *= 2
    return sample
}

/** Final size that fits in [maxSide] × [maxSide], never upscaled. */
internal fun fitInside(width: Int, height: Int, maxSide: Int): Pair<Int, Int> {
    val longest = max(width, height)
    if (longest <= maxSide) return width to height
    val scale = maxSide.toDouble() / longest
    return (width * scale).roundToInt().coerceAtLeast(1) to (height * scale).roundToInt().coerceAtLeast(1)
}
