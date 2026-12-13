package az.kendli.feature.profile

import android.content.Context
import android.graphics.Bitmap
import android.graphics.BitmapFactory
import android.graphics.Matrix
import android.media.ExifInterface
import android.net.Uri
import androidx.core.content.FileProvider
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.withContext
import java.io.ByteArrayOutputStream
import java.io.File
import java.io.IOException

/** Reading photos the user picked or took, shrunk to a size the API accepts (≤10 MB, JPEG). */
object ImageFiles {
    private const val MAX_SIDE = 2000
    private const val QUALITY = 85

    /** Decodes [uri], applies the camera's rotation, scales the longer side to ≤[maxSide] and encodes JPEG. */
    suspend fun readJpeg(context: Context, uri: Uri, maxSide: Int = MAX_SIDE): ByteArray = withContext(Dispatchers.IO) {
        val resolver = context.contentResolver
        val bounds = BitmapFactory.Options().apply { inJustDecodeBounds = true }
        val stream = resolver.openInputStream(uri) ?: throw IOException("unreadable")
        stream.use { BitmapFactory.decodeStream(it, null, bounds) } // only fills bounds; returns null by design
        val options = BitmapFactory.Options().apply { inSampleSize = sampleSizeFor(bounds.outWidth, bounds.outHeight, maxSide) }
        val decoded = resolver.openInputStream(uri)?.use { BitmapFactory.decodeStream(it, null, options) } ?: throw IOException("undecodable")
        val rotation = runCatching {
            resolver.openInputStream(uri)?.use {
                when (ExifInterface(it).getAttributeInt(ExifInterface.TAG_ORIENTATION, ExifInterface.ORIENTATION_NORMAL)) {
                    ExifInterface.ORIENTATION_ROTATE_90 -> 90f
                    ExifInterface.ORIENTATION_ROTATE_180 -> 180f
                    ExifInterface.ORIENTATION_ROTATE_270 -> 270f
                    else -> 0f
                }
            } ?: 0f
        }.getOrDefault(0f)
        val longer = maxOf(decoded.width, decoded.height)
        val scale = if (longer > maxSide) maxSide.toFloat() / longer else 1f
        val matrix = Matrix().apply { if (scale != 1f) postScale(scale, scale); if (rotation != 0f) postRotate(rotation) }
        val finalBitmap = if (scale == 1f && rotation == 0f) decoded
        else Bitmap.createBitmap(decoded, 0, 0, decoded.width, decoded.height, matrix, true)
        ByteArrayOutputStream().use { out ->
            finalBitmap.compress(Bitmap.CompressFormat.JPEG, QUALITY, out)
            if (finalBitmap !== decoded) finalBitmap.recycle()
            decoded.recycle()
            out.toByteArray()
        }
    }

    /** A fresh file in the cache for the camera to write into, shared through this module's FileProvider. */
    fun newCameraUri(context: Context, name: String): Uri {
        val dir = File(context.cacheDir, "profile_camera").apply { mkdirs() }
        val file = File(dir, "$name-${System.currentTimeMillis()}.jpg")
        return FileProvider.getUriForFile(context, "${context.packageName}.profile.fileprovider", file)
    }

    /** Removes camera shots once they were uploaded (or abandoned); they are only needed for one upload. */
    fun clearCameraFiles(context: Context) {
        File(context.cacheDir, "profile_camera").listFiles()?.forEach { it.delete() }
    }
}

/** Own subclass so this provider never clashes with another module's FileProvider in the merged manifest. */
class ProfileFileProvider : FileProvider()
