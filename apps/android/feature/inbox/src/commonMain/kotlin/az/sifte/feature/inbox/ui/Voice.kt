package az.sifte.feature.inbox.ui

import androidx.compose.runtime.Composable
import androidx.compose.runtime.DisposableEffect
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.remember
import kotlinx.coroutines.delay

/** What the one shared player is doing; bubbles compare [messageId] with their own id. */
data class PlaybackState(
    val messageId: String? = null,
    val playing: Boolean = false,
    val preparing: Boolean = false,
    val positionMs: Int = 0,
    val failedId: String? = null,
)

/** Plays one voice message at a time (remote URL or a file on this phone). [state] is Compose state. */
interface VoicePlayer {
    val state: PlaybackState
    fun toggle(messageId: String, source: String?)
    /** Called about every 200 ms while playing to move the progress bar. */
    fun tick()
    fun stop()
}

internal expect fun newVoicePlayer(): VoicePlayer

/** A player tied to the screen: it stops when the screen leaves composition. */
@Composable
fun rememberVoicePlayer(): VoicePlayer {
    val player = remember { newVoicePlayer() }
    DisposableEffect(player) { onDispose { player.stop() } }
    LaunchedEffect(player.state.playing) {
        while (player.state.playing) {
            player.tick()
            delay(200)
        }
    }
    return player
}

/** A finished recording: the file's path and its length. */
data class VoiceClip(val path: String, val durationMs: Long)

/**
 * Records a voice note as AAC in an MPEG-4 container (.m4a, "audio/mp4"), one of the formats
 * POST /media/voice accepts. Recording stops by itself after 60 s.
 */
interface VoiceRecorder {
    /** Elapsed milliseconds of the current recording, 0 when idle. */
    fun elapsedMs(): Long
    /** Returns false when the microphone could not be opened (busy, missing, no permission). */
    fun start(onMaxReached: () -> Unit): Boolean
    /** Stops and returns the recording, or null when nothing usable was recorded. */
    fun stop(): VoiceClip?
    /** Stops and throws the recording away. */
    fun cancel()
}

@Composable
internal expect fun rememberVoiceRecorder(): VoiceRecorder

interface MicPermission {
    fun allowed(): Boolean
    fun ask()
}

@Composable
internal expect fun rememberMicPermission(onAnswer: (Boolean) -> Unit): MicPermission
