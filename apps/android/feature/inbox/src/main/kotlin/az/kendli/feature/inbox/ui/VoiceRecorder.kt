package az.kendli.feature.inbox.ui

import android.content.Context
import android.media.MediaRecorder
import android.os.Build
import android.os.SystemClock
import az.kendli.feature.inbox.logic.MAX_VOICE_SECONDS
import java.io.File

/**
 * Records a voice note as AAC in an MPEG-4 container (.m4a, "audio/mp4"), one of the formats
 * POST /media/voice accepts. Recording stops by itself after 60 s ([onMaxReached]).
 */
class VoiceRecorder(private val context: Context) {
    private var recorder: MediaRecorder? = null
    private var file: File? = null
    private var startedAt = 0L
    /** Set when MediaRecorder stopped itself at the limit; some devices then throw from stop() although the file is complete. */
    @Volatile private var hitLimit = false

    val isRecording: Boolean get() = recorder != null

    /** Elapsed milliseconds of the current recording, 0 when idle. */
    fun elapsedMs(): Long = if (recorder != null) SystemClock.elapsedRealtime() - startedAt else 0L

    /** Returns false when the microphone could not be opened (busy, missing, no permission). */
    fun start(onMaxReached: () -> Unit): Boolean {
        if (recorder != null) return true
        val out = File(context.cacheDir, "voice-${System.currentTimeMillis()}.m4a")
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
    fun stop(): Pair<File, Long>? {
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
        return out to duration
    }

    /** Stops and throws the recording away. */
    fun cancel() {
        stop()?.first?.delete()
    }

    @Suppress("DEPRECATION")
    private fun newRecorder(): MediaRecorder =
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.S) MediaRecorder(context) else MediaRecorder()
}
