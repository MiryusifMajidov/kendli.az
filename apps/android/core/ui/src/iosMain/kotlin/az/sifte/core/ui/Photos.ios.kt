@file:OptIn(ExperimentalForeignApi::class)

package az.sifte.core.ui

import androidx.compose.runtime.Composable
import androidx.compose.runtime.SideEffect
import androidx.compose.runtime.remember
import kotlinx.cinterop.ExperimentalForeignApi
import kotlinx.cinterop.addressOf
import kotlinx.cinterop.useContents
import kotlinx.cinterop.usePinned
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.IO
import kotlinx.coroutines.withContext
import org.koin.core.module.Module
import org.koin.dsl.module
import platform.AVFoundation.AVAuthorizationStatusAuthorized
import platform.AVFoundation.AVAuthorizationStatusNotDetermined
import platform.AVFoundation.AVCaptureDevice
import platform.AVFoundation.AVMediaTypeVideo
import platform.AVFoundation.authorizationStatusForMediaType
import platform.AVFoundation.requestAccessForMediaType
import platform.CoreGraphics.CGRectMake
import platform.CoreGraphics.CGSizeMake
import platform.Foundation.NSCachesDirectory
import platform.Foundation.NSData
import platform.Foundation.NSFileManager
import platform.Foundation.NSItemProvider
import platform.Foundation.NSSearchPathForDirectoriesInDomains
import platform.Foundation.NSURL
import platform.Foundation.NSUUID
import platform.Foundation.NSUserDomainMask
import platform.Foundation.writeToFile
import platform.PhotosUI.PHPickerConfiguration
import platform.PhotosUI.PHPickerFilter
import platform.PhotosUI.PHPickerResult
import platform.PhotosUI.PHPickerViewController
import platform.PhotosUI.PHPickerViewControllerDelegateProtocol
import platform.UIKit.UIGraphicsImageRenderer
import platform.UIKit.UIGraphicsImageRendererFormat
import platform.UIKit.UIImage
import platform.UIKit.UIImageJPEGRepresentation
import platform.UIKit.UIImagePickerController
import platform.UIKit.UIImagePickerControllerDelegateProtocol
import platform.UIKit.UIImagePickerControllerOriginalImage
import platform.UIKit.UIImagePickerControllerSourceType
import platform.UIKit.UINavigationControllerDelegateProtocol
import platform.darwin.NSObject
import platform.darwin.dispatch_async
import platform.darwin.dispatch_get_main_queue
import platform.posix.memcpy

private const val IMAGE_TYPE = "public.image"

/** Reads as an unreadable photo, so the screen says that one of them failed. */
private const val UNREADABLE = "file:///unreadable"

private fun cachesDir(): String = NSSearchPathForDirectoriesInDomains(NSCachesDirectory, NSUserDomainMask, true).first() as String

private fun newFile(dir: String, extension: String = "jpg"): String {
    NSFileManager.defaultManager.createDirectoryAtPath(dir, withIntermediateDirectories = true, attributes = null, error = null)
    return "$dir/${NSUUID().UUIDString}.$extension"
}

private fun onMain(block: () -> Unit) = dispatch_async(dispatch_get_main_queue(), block)

/** Needs no permission: the picker runs outside the app and hands over only what was chosen. */
@Composable
actual fun rememberPhotoPicker(onPicked: (List<String>) -> Unit): (max: Int) -> Unit {
    // The picker keeps its delegate weakly; the composition keeps this one alive.
    val delegate = remember { PickerDelegate() }
    SideEffect { delegate.onPicked = onPicked }
    return remember(delegate) {
        { max ->
            val configuration = PHPickerConfiguration().apply {
                selectionLimit = max.toLong().coerceAtLeast(1)
                filter = PHPickerFilter.imagesFilter
            }
            val picker = PHPickerViewController(configuration = configuration)
            picker.delegate = delegate
            topViewController()?.presentViewController(picker, animated = true, completion = null)
        }
    }
}

private class PickerDelegate : NSObject(), PHPickerViewControllerDelegateProtocol {
    var onPicked: (List<String>) -> Unit = {}

    override fun picker(picker: PHPickerViewController, didFinishPicking: List<*>) {
        picker.dismissViewControllerAnimated(true, completion = null)
        val providers = didFinishPicking.filterIsInstance<PHPickerResult>().map { it.itemProvider }
        if (providers.isEmpty()) return
        // Filled on the main thread only; keeps the order the user chose.
        val files = arrayOfNulls<String>(providers.size)
        var left = providers.size
        providers.forEachIndexed { index, provider ->
            copy(provider) { file ->
                files[index] = file
                if (--left == 0) onPicked(files.map { it ?: UNREADABLE })
            }
        }
    }

    /** The provider's file disappears when its callback returns, so it is copied right there. */
    private fun copy(provider: NSItemProvider, done: (String?) -> Unit) {
        provider.loadFileRepresentationForTypeIdentifier(IMAGE_TYPE) { url, _ ->
            val source = url?.path
            val target = source?.let { newFile("${cachesDir()}/picked", it.substringAfterLast('.', "jpg")) }
            val ok = source != null && target != null &&
                NSFileManager.defaultManager.copyItemAtPath(source, toPath = target, error = null)
            onMain { done(if (ok) "file://$target" else null) }
        }
    }
}

@Composable
actual fun rememberCamera(owner: String, onTaken: (String) -> Unit, onProblem: (CameraProblem) -> Unit): Camera {
    val camera = remember(owner) { IosCamera(owner) }
    SideEffect {
        camera.onTaken = onTaken
        camera.onProblem = onProblem
    }
    return camera
}

private class IosCamera(private val owner: String) : Camera {
    var onTaken: (String) -> Unit = {}
    var onProblem: (CameraProblem) -> Unit = {}

    /** Kept here because the picker holds it weakly. */
    private val delegate = CameraDelegate(::taken)

    private fun hasCamera() = UIImagePickerController.isSourceTypeAvailable(UIImagePickerControllerSourceType.UIImagePickerControllerSourceTypeCamera)

    override fun allowed(): Boolean =
        !hasCamera() || AVCaptureDevice.authorizationStatusForMediaType(AVMediaTypeVideo) == AVAuthorizationStatusAuthorized

    override fun askPermission() {
        // The system asks only once; after a "no" only the Settings app can change it.
        if (AVCaptureDevice.authorizationStatusForMediaType(AVMediaTypeVideo) != AVAuthorizationStatusNotDetermined) {
            if (allowed()) open() else onProblem(CameraProblem.Denied)
            return
        }
        AVCaptureDevice.requestAccessForMediaType(AVMediaTypeVideo) { granted ->
            onMain { if (granted) open() else onProblem(CameraProblem.Denied) }
        }
    }

    override fun open() {
        val host = topViewController()
        if (!hasCamera() || host == null) { onProblem(CameraProblem.Unavailable); return }
        val picker = UIImagePickerController()
        picker.sourceType = UIImagePickerControllerSourceType.UIImagePickerControllerSourceTypeCamera
        picker.delegate = delegate
        host.presentViewController(picker, animated = true, completion = null)
    }

    private fun taken(image: UIImage?) {
        val file = newFile("${cachesDir()}/camera/$owner")
        val saved = image?.let { UIImageJPEGRepresentation(it, 0.95) }?.writeToFile(file, atomically = true) == true
        if (saved) onTaken("file://$file") else onProblem(CameraProblem.Unavailable)
    }
}

private class CameraDelegate(private val onImage: (UIImage?) -> Unit) :
    NSObject(), UIImagePickerControllerDelegateProtocol, UINavigationControllerDelegateProtocol {

    override fun imagePickerController(picker: UIImagePickerController, didFinishPickingMediaWithInfo: Map<Any?, *>) {
        picker.dismissViewControllerAnimated(true, completion = null)
        onImage(didFinishPickingMediaWithInfo[UIImagePickerControllerOriginalImage] as? UIImage)
    }

    override fun imagePickerControllerDidCancel(picker: UIImagePickerController) {
        picker.dismissViewControllerAnimated(true, completion = null)
    }
}

internal actual val photoModule: Module = module { single<PhotoFiles> { IosPhotoFiles() } }

private class IosPhotoFiles : PhotoFiles {
    override val cacheDir: String get() = cachesDir()

    override suspend fun jpeg(photo: String, maxSide: Int): ByteArray? = withContext(Dispatchers.IO) {
        val path = NSURL.URLWithString(photo)?.path ?: return@withContext null
        val image = UIImage.imageWithContentsOfFile(path) ?: return@withContext null
        // The size in points already takes the camera's rotation into account.
        val (w, h) = image.size.useContents { width * image.scale to height * image.scale }
        if (w <= 0.0 || h <= 0.0) return@withContext null
        val scale = minOf(1.0, maxSide / maxOf(w, h))
        val width = maxOf(1.0, w * scale)
        val height = maxOf(1.0, h * scale)
        val format = UIGraphicsImageRendererFormat().apply { this.scale = 1.0; opaque = true }
        val upright = UIGraphicsImageRenderer(size = CGSizeMake(width, height), format = format)
            .imageWithActions { image.drawInRect(CGRectMake(0.0, 0.0, width, height)) }
        UIImageJPEGRepresentation(upright, JPEG_QUALITY / 100.0)?.toByteArray()
    }
}

private fun NSData.toByteArray(): ByteArray {
    val out = ByteArray(length.toInt())
    if (out.isNotEmpty()) out.usePinned { memcpy(it.addressOf(0), bytes, length) }
    return out
}
