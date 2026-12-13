package az.kendli.feature.inbox.ui

import android.media.AudioAttributes
import android.media.MediaPlayer
import androidx.compose.runtime.Composable
import androidx.compose.runtime.DisposableEffect
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import kotlinx.coroutines.delay

/** What the one shared player is doing; bubbles compare [messageId] with their own id. */
data class PlaybackState(
    val messageId: String? = null,
    val playing: Boolean = false,
    val preparing: Boolean = false,
    val positionMs: Int = 0,
    val failedId: String? = null,
)

/**
 * Plays one voice message at a time with [MediaPlayer] (remote URL or local file).
 * Preparation is asynchronous, so nothing blocks the main thread.
 */
class VoicePlayer {
    var state by mutableStateOf(PlaybackState())
        private set

    private var player: MediaPlayer? = null

    fun toggle(messageId: String, source: String?) {
        val current = state
        if (current.messageId == messageId && player != null) {
            val p = player ?: return
            if (current.preparing) return
            if (p.isPlaying) {
                p.pause()
                state = current.copy(playing = false)
            } else {
                p.start()
                state = current.copy(playing = true)
            }
            return
        }
        release()
        if (source.isNullOrBlank()) {
            state = PlaybackState(failedId = messageId)
            return
        }
        val p = MediaPlayer()
        player = p
        state = PlaybackState(messageId = messageId, preparing = true)
        try {
            p.setAudioAttributes(
                AudioAttributes.Builder()
                    .setUsage(AudioAttributes.USAGE_MEDIA)
                    .setContentType(AudioAttributes.CONTENT_TYPE_SPEECH)
                    .build(),
            )
            p.setDataSource(source)
            p.setOnPreparedListener {
                if (player === it) {
                    it.start()
                    state = state.copy(preparing = false, playing = true)
                }
            }
            p.setOnCompletionListener {
                if (player === it) state = state.copy(playing = false, positionMs = 0)
            }
            p.setOnErrorListener { mp, _, _ ->
                if (player === mp) {
                    release()
                    state = PlaybackState(failedId = messageId)
                }
                true
            }
            p.prepareAsync()
        } catch (e: Exception) {
            release()
            state = PlaybackState(failedId = messageId)
        }
    }

    /** Called about every 200 ms while playing to move the progress bar. */
    fun tick() {
        val p = player ?: return
        if (state.playing) state = state.copy(positionMs = runCatching { p.currentPosition }.getOrDefault(state.positionMs))
    }

    fun stop() {
        release()
        state = PlaybackState()
    }

    private fun release() {
        player?.let { runCatching { it.reset() }; runCatching { it.release() } }
        player = null
    }
}

/** A player tied to the screen: it stops when the screen leaves composition. */
@Composable
fun rememberVoicePlayer(): VoicePlayer {
    val player = remember { VoicePlayer() }
    DisposableEffect(player) { onDispose { player.stop() } }
    LaunchedEffect(player.state.playing) {
        while (player.state.playing) {
            player.tick()
            delay(200)
        }
    }
    return player
}
