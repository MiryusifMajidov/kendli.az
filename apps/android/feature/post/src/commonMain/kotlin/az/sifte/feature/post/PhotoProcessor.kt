package az.sifte.feature.post

import az.sifte.core.ui.PhotoFiles
import az.sifte.core.ui.cameraDir
import az.sifte.core.ui.clearFiles
import kotlin.uuid.ExperimentalUuidApi
import kotlin.uuid.Uuid
import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.IO
import kotlinx.coroutines.SupervisorJob
import kotlinx.coroutines.launch
import kotlinx.coroutines.withContext
import kotlinx.io.buffered
import kotlinx.io.files.Path
import kotlinx.io.files.SystemFileSystem

/** Longest side of the uploaded photos. */
private const val MAX_SIDE = 2000

/** Keeps this wizard's camera shots apart from other features'. */
internal const val CAMERA_OWNER = "post"

/**
 * Turns a picked or captured image (JPEG, PNG, WebP, HEIC…) into an upright JPEG of at most 2000 px in the
 * app cache. The server cannot decode HEIC, and smaller files upload faster on village networks.
 */
class PhotoProcessor(private val files: PhotoFiles) {

    /** Koin keeps one PhotoProcessor for the whole app, so this scope lives as long as the process. */
    private val background = CoroutineScope(SupervisorJob() + Dispatchers.IO)

    private val dir: String get() = "${files.cacheDir}/post_photos"

    /** Null when the image cannot be read. Runs off the main thread. */
    @OptIn(ExperimentalUuidApi::class)
    suspend fun prepare(photo: String): DraftPhoto? = withContext(Dispatchers.IO) {
        val jpeg = files.jpeg(photo, MAX_SIDE) ?: return@withContext null
        runCatching {
            SystemFileSystem.createDirectories(Path(dir))
            val id = Uuid.random().toString()
            val path = Path("$dir/$id.jpg")
            SystemFileSystem.sink(path).buffered().use { it.write(jpeg) }
            DraftPhoto(id, path.toString())
        }.getOrNull()
    }

    /** The same photo after an update of the app, which on iPhone can move the app's folders. */
    fun relocated(photo: DraftPhoto): DraftPhoto = photo.copy(path = "$dir/${photo.path.substringAfterLast('/')}")

    fun delete(photo: DraftPhoto) {
        background.launch { runCatching { SystemFileSystem.delete(Path(photo.path), mustExist = false) } }
    }

    /** A shot already turned into a [DraftPhoto]; its full-size original is no longer needed. Gallery photos stay. */
    fun deleteOriginal(photo: String) {
        val path = photo.removePrefix("file://")
        if (path == photo || !path.startsWith(files.cacheDir)) return
        background.launch { runCatching { SystemFileSystem.delete(Path(path), mustExist = false) } }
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
        clearFiles(dir)
        clearFiles(files.cameraDir(CAMERA_OWNER))
    }
}
