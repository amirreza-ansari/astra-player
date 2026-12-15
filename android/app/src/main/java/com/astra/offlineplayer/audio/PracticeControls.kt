@file:androidx.annotation.OptIn(androidx.media3.common.util.UnstableApi::class)

package com.astra.offlineplayer.audio

import android.os.SystemClock
import androidx.media3.common.Player
import androidx.media3.exoplayer.ExoPlayer
import androidx.media3.exoplayer.PlayerMessage
import com.facebook.react.bridge.WritableMap
import kotlinx.coroutines.*

internal class PracticeControls(
  private val player: ExoPlayer, private val scope: CoroutineScope, private val changed: () -> Unit,
) {
  private var start = -1L
  private var end = -1L
  private var boundary: PlayerMessage? = null
  private var timer = ""
  private var deadline = 0L
  private var fade = false
  private var normal = 1f
  private var timerJob: Job? = null
  private var generation = 0
  val blocksAdvance get() = end >= 0 || timer == "end"
  val looping get() = end >= 0

  fun command(action: String, value: Long, flag: Boolean) {
    when (action) {
      "setA" -> {
        start = player.currentPosition
        end = -1
      }
      "setB" -> {
        val position = player.currentPosition
        require(start >= 0 && position - start >= 500) { "Set B at least 0.5 seconds after A." }
        end = position
        player.seekTo(start)
      }
      "clear" -> clearLoop()
      "duration", "end" -> {
        cancel()
        normal = player.volume
        timer = action
        fade = flag
        deadline = SystemClock.elapsedRealtime() + value.coerceIn(1_000, 86_400_000)
      }
      "cancel" -> cancel()
      else -> error("Unknown playback action")
    }
  }

  private fun clearLoop() {
    start = -1
    end = -1
    boundary?.cancel()
    boundary = null
  }

  fun seek(position: Long) {
    if (end >= 0 && position !in start until end) clearLoop()
  }

  fun trackChanged() {
    clearLoop()
    if (timer == "end") cancel()
  }

  private fun remaining(): Long = when (timer) {
    "duration" -> deadline - SystemClock.elapsedRealtime()
    "end" -> ((player.duration - player.currentPosition) / player.playbackParameters.speed).toLong()
    else -> 0
  }.coerceAtLeast(0)

  fun write(map: WritableMap) {
    map.putDouble("startMs", start.toDouble())
    map.putDouble("endMs", end.toDouble())
    map.putString("timer", timer)
    map.putDouble("remainingMs", remaining().toDouble())
    map.putBoolean("fade", fade)
  }

  fun schedule() {
    val token = ++generation
    boundary?.cancel()
    boundary = null
    if (player.pauseAtEndOfMediaItems != blocksAdvance) player.pauseAtEndOfMediaItems = blocksAdvance
    if (end >= 0 && player.currentMediaItem != null) {
      boundary = player.createMessage { _, _ ->
        if (token == generation && end >= 0) {
          if (timer == "end") {
            clearLoop()
            changed()
          } else {
            player.seekTo(start)
          }
        }
      }.setLooper(player.applicationLooper).setPosition(end).send()
    }
    timerJob?.cancel()
    if (timer.isEmpty() || (timer == "end" && (!player.isPlaying || player.duration <= 0))) return
    timerJob = scope.launch {
      val fadeMs = if (fade) 10_000L else 0L
      if (fade && remaining() > fadeMs) player.volume = normal
      delay((remaining() - fadeMs).coerceAtLeast(0))
      while (isActive && token == generation) {
        val left = remaining()
        if (left <= 0) {
          if (timer == "duration") finish()
          break
        }
        if (fade) player.volume = normal * (left / 10000f).coerceAtMost(1f)
        delay(if (fade) minOf(40L, left) else left)
      }
    }
  }

  fun reachedEnd() {
    if (timer == "end") {
      clearLoop()
      finish()
    } else if (end >= 0) {
      player.seekTo(start)
      player.play()
    }
  }

  fun expireIfNeeded() {
    if (timer == "duration" && remaining() == 0L) finish()
  }

  private fun finish() {
    player.pause()
    cancel()
    changed()
  }

  private fun cancel() {
    timerJob?.cancel()
    if (timer.isNotEmpty()) player.volume = normal
    timer = ""
    fade = false
  }

  fun close() {
    clearLoop()
    cancel()
  }
}
