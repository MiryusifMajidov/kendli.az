package az.sifte.feature.inbox.ui

import android.Manifest
import android.content.pm.PackageManager
import androidx.activity.compose.rememberLauncherForActivityResult
import androidx.activity.result.contract.ActivityResultContracts
import androidx.compose.runtime.Composable
import androidx.compose.runtime.remember
import androidx.compose.ui.platform.LocalContext
import androidx.core.content.ContextCompat
import az.sifte.core.ui.nowMillis
import android.content.Context
import android.media.MediaRecorder
import android.os.Build
import android.os.SystemClock
import az.sifte.feature.inbox.logic.MAX_VOICE_SECONDS
import java.io.File

/** [VoiceRecorder] with MediaRecorder, which stops itself at the limit. */
private class AndroidVoiceRecorder(private val context: Context) : VoiceRecorder {
    private var recorder: MediaRecorder? = null
    private var file: File? = null
    private var startedAt = 0L
    /** Set when MediaRecorder stopped itself at the limit; some devices then throw from stop() although the file is complete. */
    @Volatile private var hitLimit = false

    /** Elapsed milliseconds of the current recording, 0 when idle. */
    override fun elapsedMs(): Long = if (recorder != null) SystemClock.elapsedRealtime() - startedAt else 0L

    /** Returns false when the microphone could not be opened (busy, missing, no permission). */
    override fun start(onMaxReached: () -> Unit): Boolean {
        if (recorder != null) return true
        val out = File(context.cacheDir, "voice-${nowMillis()}.m4a")
        val r = newRecorder()
        return try {
            r.setAudioSource(MediaRecorder.AudioSource.MIC)
            r.setOutputFormat(MediaRecorder.OutputFormat.MPEG_4)
            r.setAudioEncoder(MediaRecorder.AudioEncoder.AAC)
            r.setAudioChannels(1)
            r.setAudioSamplingRate(44_100)
            r.setAudioEncodingBitRate(64_000)
            r.setMaxDuration(MAX_VOICE_SECONDS * 1_000)
            r.setOutputFile(out.absolutePath)
            r.setOnInfoListener { _, what, _ ->
                if (what == MediaRecorder.MEDIA_RECORDER_INFO_MAX_DURATION_REACHED) {
                    hitLimit = true
                    onMaxReached()
                }
            }
            r.prepare()
            r.start()
            recorder = r
            file = out
            startedAt = SystemClock.elapsedRealtime()
            hitLimit = false
            true
        } catch (e: Exception) {
            runCatching { r.release() }
            out.delete()
            false
        }
    }

    /** Stops and returns the file with its length, or null when nothing usable was recorded. */
    override fun stop(): VoiceClip? {
        val r = recorder ?: return null
        val out = file
        val duration = elapsedMs().coerceAtMost(MAX_VOICE_SECONDS * 1_000L)
        recorder = null
        file = null
        val ok = runCatching { r.stop() }.isSuccess || hitLimit
        hitLimit = false
        runCatching { r.release() }
        if (!ok || out == null || !out.exists() || out.length() == 0L) {
            out?.delete()
            return null
        }
        return VoiceClip(out.absolutePath, duration)
    }

    /** Stops and throws the recording away. */
    override fun cancel() {
        stop()?.let { File(it.path).delete() }
    }

    @Suppress("DEPRECATION")
    private fun newRecorder(): MediaRecorder =
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.S) MediaRecorder(context) else MediaRecorder()
}

@Composable
internal actual fun rememberVoiceRecorder(): VoiceRecorder {
    val context = LocalContext.current.applicationContext
    return remember { AndroidVoiceRecorder(context) }
}

@Composable
internal actual fun rememberMicPermission(onAnswer: (Boolean) -> Unit): MicPermission {
    val context = LocalContext.current
    val launcher = rememberLauncherForActivityResult(ActivityResultContracts.RequestPermission(), onAnswer)
    return object : MicPermission {
        override fun allowed() = ContextCompat.checkSelfPermission(context, Manifest.permission.RECORD_AUDIO) == PackageManager.PERMISSION_GRANTED
        override fun ask() = launcher.launch(Manifest.permission.RECORD_AUDIO)
    }
}
