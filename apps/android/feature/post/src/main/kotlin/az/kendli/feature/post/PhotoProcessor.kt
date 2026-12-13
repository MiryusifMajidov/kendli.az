package az.kendli.feature.post

import android.content.Context
import android.graphics.Bitmap
import android.graphics.BitmapFactory
import android.graphics.Matrix
import android.media.ExifInterface
import android.net.Uri
import java.io.File
import java.util.UUID
import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.SupervisorJob
import kotlinx.coroutines.launch
import kotlinx.coroutines.withContext
import kotlin.math.max
import kotlin.math.roundToInt

/** Longest side and JPEG quality of the uploaded photos. */
object PhotoSpec {
    const val MAX_SIDE = 2000
    const val JPEG_QUALITY = 85

    /** Largest power-of-two step that still leaves the longest side at or above [MAX_SIDE]. */
    fun sampleSize(width: Int, height: Int, maxSide: Int = MAX_SIDE): Int {
        var sample = 1
        while (max(width, height) / (sample * 2) >= maxSide) sample *= 2
        return sample
    }

    /** Final size that fits in [maxSide] × [maxSide], never upscaled. */
    fun fit(width: Int, height: Int, maxSide: Int = MAX_SIDE): Pair<Int, Int> {
        val longest = max(width, height)
        if (longest <= maxSide) return width to height
        val scale = maxSide.toDouble() / longest
        return (width * scale).roundToInt().coerceAtLeast(1) to (height * scale).roundToInt().coerceAtLeast(1)
    }
}

/**
 * Turns a picked or captured image (JPEG, PNG, WebP, HEIC…) into an upright JPEG of at most 2000 px in the
 * app cache. The server cannot decode HEIC, and smaller files upload faster on village networks.
 */
class PhotoProcessor(private val context: Context) {

    /** Koin keeps one PhotoProcessor for the whole app, so this scope lives as long as the process. */
    private val background = CoroutineScope(SupervisorJob() + Dispatchers.IO)

    private val dir: File get() = File(context.cacheDir, "post_photos").apply { mkdirs() }

    /** A new empty file for the camera to write into (shared through [PostFileProvider]). */
    fun newCameraFile(): File = File(File(context.cacheDir, "post_camera").apply { mkdirs() }, "camera_${UUID.randomUUID()}.jpg")

    /** Null when the image cannot be read. Runs off the main thread. */
    suspend fun prepare(uri: Uri): DraftPhoto? = withContext(Dispatchers.IO) {
        runCatching {
            val resolver = context.contentResolver
            val bounds = BitmapFactory.Options().apply { inJustDecodeBounds = true }
            // With inJustDecodeBounds the decoder returns null and only fills in the size.
            val boundsStream = resolver.openInputStream(uri) ?: return@runCatching null
            boundsStream.use { BitmapFactory.decodeStream(it, null, bounds) }
            if (bounds.outWidth <= 0 || bounds.outHeight <= 0) return@runCatching null

            val options = BitmapFactory.Options().apply { inSampleSize = PhotoSpec.sampleSize(bounds.outWidth, bounds.outHeight) }
            val decoded = resolver.openInputStream(uri)?.use { BitmapFactory.decodeStream(it, null, options) } ?: return@runCatching null
            val rotation = resolver.openInputStream(uri)?.use { exifRotation(it) } ?: 0

            val (w, h) = PhotoSpec.fit(decoded.width, decoded.height)
            val matrix = Matrix().apply {
                postScale(w.toFloat() / decoded.width, h.toFloat() / decoded.height)
                if (rotation != 0) postRotate(rotation.toFloat())
            }
            val output = if (w == decoded.width && h == decoded.height && rotation == 0) decoded
            else Bitmap.createBitmap(decoded, 0, 0, decoded.width, decoded.height, matrix, true)

            val id = UUID.randomUUID().toString()
            val file = File(dir, "$id.jpg")
            file.outputStream().use { output.compress(Bitmap.CompressFormat.JPEG, PhotoSpec.JPEG_QUALITY, it) }
            if (output !== decoded) output.recycle()
            decoded.recycle()
            DraftPhoto(id, file.absolutePath)
        }.getOrNull()
    }

    fun delete(photo: DraftPhoto) {
        background.launch { runCatching { File(photo.path).delete() } }
    }

    fun deleteCameraFile(file: File) {
        background.launch { runCatching { file.delete() } }
    }

    /**
     * Same as [clearAll], but on this app-wide singleton's own scope: used right before the wizard's view
     * model is cleared, which would cancel a viewModelScope job before the files are gone.
     */
    fun clearAllInBackground() {
        background.launch { clearAll() }
    }

    /** Removes every cached photo once the listing is posted or the draft is thrown away. */
    suspend fun clearAll() = withContext(Dispatchers.IO) {
        runCatching { File(context.cacheDir, "post_photos").deleteRecursively() }
        runCatching { File(context.cacheDir, "post_camera").deleteRecursively() }
        Unit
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
