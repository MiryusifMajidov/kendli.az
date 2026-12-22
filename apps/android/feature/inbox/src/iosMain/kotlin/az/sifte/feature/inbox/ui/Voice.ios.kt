@file:OptIn(ExperimentalForeignApi::class)

package az.sifte.feature.inbox.ui

import androidx.compose.runtime.Composable
import androidx.compose.runtime.SideEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import az.sifte.feature.inbox.logic.MAX_VOICE_SECONDS
import kotlinx.cinterop.ExperimentalForeignApi
import kotlinx.cinterop.ObjCSignatureOverride
import platform.AVFAudio.AVAudioRecorder
import platform.AVFAudio.AVAudioRecorderDelegateProtocol
import platform.AVFAudio.AVAudioSession
import platform.AVFAudio.AVAudioSessionCategoryPlayAndRecord
import platform.AVFAudio.AVAudioSessionCategoryPlayback
import platform.AVFAudio.AVAudioSessionRecordPermissionGranted
import platform.AVFAudio.AVEncoderBitRateKey
import platform.AVFAudio.AVFormatIDKey
import platform.AVFAudio.AVNumberOfChannelsKey
import platform.AVFAudio.AVSampleRateKey
import platform.AVFAudio.setActive
import platform.AVFoundation.AVPlayer
import platform.AVFoundation.AVPlayerItem
import platform.AVFoundation.AVPlayerItemDidPlayToEndTimeNotification
import platform.AVFoundation.AVPlayerItemStatusFailed
import platform.AVFoundation.AVPlayerItemStatusReadyToPlay
import platform.AVFoundation.currentItem
import platform.AVFoundation.currentTime
import platform.AVFoundation.pause
import platform.AVFoundation.play
import platform.AVFoundation.seekToTime
import platform.CoreAudioTypes.kAudioFormatMPEG4AAC
import platform.CoreMedia.CMTimeGetSeconds
import platform.CoreMedia.CMTimeMake
import platform.Foundation.NSFileManager
import platform.Foundation.NSNotificationCenter
import platform.Foundation.NSOperationQueue
import platform.Foundation.NSProcessInfo
import platform.Foundation.NSTemporaryDirectory
import platform.Foundation.NSURL
import platform.Foundation.NSUUID
import platform.darwin.NSObject
import platform.darwin.NSObjectProtocol
import platform.darwin.dispatch_async
import platform.darwin.dispatch_get_main_queue

internal actual fun newVoicePlayer(): VoicePlayer = IosVoicePlayer()

private class IosVoicePlayer : VoicePlayer {
    override var state by mutableStateOf(PlaybackState())
        private set

    private var player: AVPlayer? = null
    private var endObserver: NSObjectProtocol? = null

    override fun toggle(messageId: String, source: String?) {
        val current = state
        val open = player
        if (open != null && current.messageId == messageId) {
            if (current.playing) open.pause() else open.play()
            state = current.copy(playing = !current.playing)
            return
        }
        release()
        val url = source?.takeIf { it.isNotBlank() }?.let { if (it.startsWith("/")) NSURL.fileURLWithPath(it) else NSURL.URLWithString(it) }
        if (url == null) {
            state = PlaybackState(failedId = messageId)
            return
        }
        // Heard through the loudspeaker even when the silent switch is on, like other voice messages.
        AVAudioSession.sharedInstance().setCategory(AVAudioSessionCategoryPlayback, error = null)
        AVAudioSession.sharedInstance().setActive(true, error = null)
        val item = AVPlayerItem(uRL = url)
        val next = AVPlayer(playerItem = item)
        player = next
        endObserver = NSNotificationCenter.defaultCenter.addObserverForName(
            AVPlayerItemDidPlayToEndTimeNotification, `object` = item, queue = NSOperationQueue.mainQueue,
        ) { _ ->
            if (player === next) {
                next.pause()
                next.seekToTime(CMTimeMake(value = 0, timescale = 1))
                state = state.copy(playing = false, positionMs = 0)
            }
        }
        next.play()
        state = PlaybackState(messageId = messageId, playing = true, preparing = true)
    }

    override fun tick() {
        val p = player ?: return
        when (p.currentItem?.status) {
            AVPlayerItemStatusFailed -> {
                val failed = state.messageId
                release()
                state = PlaybackState(failedId = failed)
            }
            AVPlayerItemStatusReadyToPlay -> {
                val seconds = CMTimeGetSeconds(p.currentTime())
                state = state.copy(preparing = false, positionMs = if (seconds.isNaN()) state.positionMs else (seconds * 1000).toInt())
            }
            else -> Unit
        }
    }

    override fun stop() {
        release()
        state = PlaybackState()
    }

    private fun release() {
        endObserver?.let { NSNotificationCenter.defaultCenter.removeObserver(it) }
        endObserver = null
        player?.pause()
        player = null
    }
}

@Composable
internal actual fun rememberVoiceRecorder(): VoiceRecorder = remember { IosVoiceRecorder() }

private class IosVoiceRecorder : VoiceRecorder {
    private var recorder: AVAudioRecorder? = null
    private var path = ""
    private var startedAt = 0.0
    private var maxReached: () -> Unit = {}

    /** Reached 60 s (or the system interrupted us): what was recorded so far is complete. */
    private val delegate = RecorderDelegate { finished -> if (recorder === finished) maxReached() }

    override fun elapsedMs(): Long =
        if (recorder == null) 0L else ((NSProcessInfo.processInfo.systemUptime - startedAt) * 1000).toLong()

    override fun start(onMaxReached: () -> Unit): Boolean {
        if (recorder != null) return true
        val session = AVAudioSession.sharedInstance()
        if (!session.setCategory(AVAudioSessionCategoryPlayAndRecord, error = null) || !session.setActive(true, error = null)) return false
        val file = NSTemporaryDirectory().trimEnd('/') + "/voice-${NSUUID().UUIDString}.m4a"
        val settings = mapOf<Any?, Any?>(
            AVFormatIDKey to kAudioFormatMPEG4AAC,
            AVNumberOfChannelsKey to 1,
            AVSampleRateKey to 44_100.0,
            AVEncoderBitRateKey to 64_000,
        )
        val r = AVAudioRecorder(uRL = NSURL.fileURLWithPath(file), settings = settings, error = null)
        r.delegate = delegate
        maxReached = onMaxReached
        if (!r.recordForDuration(MAX_VOICE_SECONDS.toDouble())) {
            session.setActive(false, error = null)
            return false
        }
        recorder = r
        path = file
        startedAt = NSProcessInfo.processInfo.systemUptime
        return true
    }

    override fun stop(): VoiceClip? {
        val r = recorder ?: return null
        val duration = elapsedMs().coerceAtMost(MAX_VOICE_SECONDS * 1_000L)
        // Cleared first: stopping calls the delegate too.
        recorder = null
        r.stop()
        AVAudioSession.sharedInstance().setActive(false, error = null)
        val saved = NSFileManager.defaultManager.fileExistsAtPath(path)
        return if (saved) VoiceClip(path, duration) else null
    }

    override fun cancel() {
        stop()?.let { NSFileManager.defaultManager.removeItemAtPath(it.path, error = null) }
    }
}

private class RecorderDelegate(private val onFinished: (AVAudioRecorder) -> Unit) : NSObject(), AVAudioRecorderDelegateProtocol {
    @ObjCSignatureOverride
    override fun audioRecorderDidFinishRecording(recorder: AVAudioRecorder, successfully: Boolean) = onFinished(recorder)
}

@Composable
internal actual fun rememberMicPermission(onAnswer: (Boolean) -> Unit): MicPermission {
    val permission = remember { IosMicPermission() }
    SideEffect { permission.onAnswer = onAnswer }
    return permission
}

private class IosMicPermission : MicPermission {
    var onAnswer: (Boolean) -> Unit = {}
    override fun allowed() = AVAudioSession.sharedInstance().recordPermission == AVAudioSessionRecordPermissionGranted
    override fun ask() = AVAudioSession.sharedInstance().requestRecordPermission { granted ->
        dispatch_async(dispatch_get_main_queue()) { onAnswer(granted) }
    }
}
