package az.sifte.core.ui

import androidx.compose.runtime.Composable
import kotlinx.io.files.Path
import kotlinx.io.files.SystemFileSystem
import org.koin.core.module.Module

/*
 * Photos from the gallery and the camera. A photo is passed around as a text address: content:// or file://
 * on Android, file:// on iPhone. It survives process death in saved state and Coil can show it.
 */

/** Opens the system's photo picker for up to the given number of photos. */
@Composable
expect fun rememberPhotoPicker(onPicked: (List<String>) -> Unit): (max: Int) -> Unit

interface Camera {
    /** False until the user allowed the camera: explain why first, then call [askPermission]. */
    fun allowed(): Boolean
    fun open()
    /** Asks the system question and opens the camera when the answer is yes. */
    fun askPermission()
}

enum class CameraProblem { Denied, Unavailable }

/** Shots are kept in [cameraDir] ([owner] keeps features apart) until [clearFiles] is called on it. */
@Composable
expect fun rememberCamera(owner: String, onTaken: (String) -> Unit, onProblem: (CameraProblem) -> Unit): Camera

/** Reads any image the phone can open as an upright JPEG, and knows where temporary files go. */
interface PhotoFiles {
    /** Without a slash at the end. The system may empty it while the app is in the background. */
    val cacheDir: String

    /** The longer side is at most [maxSide], never upscaled; null when the image cannot be read. */
    suspend fun jpeg(photo: String, maxSide: Int): ByteArray?
}

internal expect val photoModule: Module

const val JPEG_QUALITY = 85

fun PhotoFiles.cameraDir(owner: String): String = "$cacheDir/camera/$owner"

/** Deletes the files directly inside [dir]; a missing folder is fine. */
fun clearFiles(dir: String) {
    runCatching {
        val path = Path(dir)
        if (SystemFileSystem.exists(path)) SystemFileSystem.list(path).forEach { SystemFileSystem.delete(it, mustExist = false) }
    }
}
