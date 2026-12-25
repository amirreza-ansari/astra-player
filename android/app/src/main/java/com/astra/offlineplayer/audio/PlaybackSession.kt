@file:androidx.annotation.OptIn(androidx.media3.common.util.UnstableApi::class)

package com.astra.offlineplayer.audio

import android.util.Log
import android.os.SystemClock
import java.util.UUID
import androidx.media3.common.Player
import com.doublesymmetry.kotlinaudio.players.QueuedAudioPlayer
import com.doublesymmetry.trackplayer.service.MusicService
import com.astra.offlineplayer.video.VideoSession
import com.facebook.react.bridge.Arguments
import com.facebook.react.bridge.WritableMap
import kotlinx.coroutines.*

internal class PlaybackSession private constructor(
  val service: MusicService, private val queue: QueuedAudioPlayer, private val mixer: BoundaryMixer,
) : Player.Listener {
  private val player = queue.exoPlayer
  private val store = SessionStore(service.applicationContext)
  private val scope = MainScope()
  private val entries = mutableListOf<Entry>()
  private val original = mutableListOf<String>()
  private var shuffled = false
  private var crossfade = 0
  private var replayGain = false
  private var checkpoint: Job? = null
  private val playClock = PlayClock()
  private var threshold: Job? = null
  private val id get() = player.currentMediaItem?.mediaId
  private val controls = PracticeControls(player, scope) { update() }
  private var changing = false
  private var lastId: String? = null
  private var restored = false
  val ready = scope.async {
    val saved = runCatching { store.load() }.onFailure { Log.e("AstraSession", "Restore failed", it) }.getOrNull()
    ensureActive()
    if (saved != null && player.mediaItemCount == 0) {
      entries.addAll(saved.entries)
      original.addAll(saved.original)
      shuffled = saved.state.shuffle
      player.repeatMode = saved.state.repeat
      crossfade = saved.state.crossfade.coerceIn(0, 10)
      replayGain = saved.state.replayGain
      if (entries.isNotEmpty()) {
        val index = entries.indexOfFirst { it.key == saved.state.active }.coerceAtLeast(0)
        player.pause()
        queue.replaceQueue(entries.map { it.item(service) }, index,
          saved.state.position.coerceIn(0, entries[index].duration - 1))
      }
    }
    player.addListener(this@PlaybackSession)
    restored = true
    update(save = false)
  }

  private fun persist(structure: Boolean) {
    store.save(Checkpoint(id, player.currentPosition, shuffled, player.repeatMode, crossfade, replayGain),
      if (structure) entries.toList() else null, if (structure) original.toList() else emptyList())
  }

  private fun countListening() {
    threshold?.cancel()
    val entry = entries.getOrNull(player.currentMediaItemIndex)
    val wait = playClock.update(entry?.key, entry?.duration ?: 0, player.isPlaying && !controls.looping,
      SystemClock.elapsedRealtime()) {
      if (entry != null) playObserver?.invoke(Arguments.createMap().apply {
        putString("token", UUID.randomUUID().toString())
        putString("id", entry.data.getString("id"))
        putDouble("at", System.currentTimeMillis().toDouble())
      })
    }
    if (wait != null) threshold = scope.launch {
      delay(wait)
      countListening()
    }
  }

  private fun update(structure: Boolean = false, save: Boolean = true) {
    if (!restored || changing) return
    if (lastId != id) {
      lastId = id
      controls.trackChanged()
    }
    controls.schedule()
    countListening()
    val current = entries.getOrNull(player.currentMediaItemIndex)
    val next = entries.getOrNull(player.nextMediaItemIndex)
    mixer.select(current, next, if (controls.blocksAdvance || player.repeatMode == Player.REPEAT_MODE_ONE) 0 else crossfade,
      replayGain, player.currentPosition, player.isPlaying)
    if (save) persist(structure)
    if (!player.isPlaying) {
      checkpoint?.cancel()
      checkpoint = null
    } else if (checkpoint == null) {
      checkpoint = scope.launch {
        while (isActive) {
          delay(15_000)
          persist(false)
        }
      }
    }
    publish(structure)
  }

  fun lyricsPosition(entryId: String): Long {
    check(id == entryId) { "Track changed" }
    return player.currentPosition
  }

  fun publish(structure: Boolean = true) {
    observer?.invoke(Arguments.createMap().apply {
      if (structure) putArray("entries", Arguments.createArray().apply {
        entries.forEach { pushMap(it.toMap()) }
      }) else putNull("entries")
      putString("active", id)
      putDouble("positionMs", player.currentPosition.toDouble())
      putBoolean("playing", player.isPlaying)
      putBoolean("shuffle", shuffled)
      putInt("repeat", player.repeatMode)
      putInt("crossfade", crossfade)
      putBoolean("replayGain", replayGain)
      putString("error", if (player.playerError != null) "Couldn’t read this song." else null)
      controls.write(this)
    })
  }

  private inline fun edit(structure: Boolean = true, change: () -> Unit) {
    changing = true
    try { change() } finally {
      changing = false
      update(structure)
    }
  }

  fun enqueue(items: List<Entry>, action: String, index: Int) = edit {
    require(items.isNotEmpty())
    if (action == "play") {
      VideoSession.active?.stop()
      val selected = items[index]
      original.clear()
      original.addAll(items.map { it.key })
      entries.clear()
      entries.addAll(items)
      if (shuffled) entries.subList(index + 1, entries.size).shuffle()
      queue.replaceQueue(entries.map { it.item(service) }, entries.indexOf(selected), 0)
      player.play()
    } else {
      val next = action == "next" && entries.isNotEmpty()
      val position = if (next) player.currentMediaItemIndex + 1 else entries.size
      original.addAll(if (next) original.indexOf(id) + 1 else original.size, items.map { it.key })
      entries.addAll(position, items)
      queue.add(items.map { it.item(service) }, position)
    }
  }

  fun removeUnavailable(keys: Set<String>) {
    val positions = entries.indices.filter { entries[it].key in keys }
    if (positions.isEmpty()) return
    edit {
      if (id in keys && entries.drop(player.currentMediaItemIndex).all { it.key in keys }) player.pause()
      entries.removeAll { it.key in keys }
      original.removeAll(keys)
      queue.remove(positions)
    }
  }

  private fun move(from: Int, to: Int) {
    if (from == to) return
    entries.add(to, entries.removeAt(from))
    queue.move(from, to)
  }

  private fun shuffle() {
    val target = if (shuffled) original else entries.map { it.key }.toMutableList().apply {
      subList((player.currentMediaItemIndex + 1).coerceAtMost(size), size).shuffle()
    }
    shuffled = !shuffled
    val byKey = entries.associateBy { it.key }
    entries.clear()
    entries.addAll(target.map { byKey.getValue(it) })
    queue.reorder(entries.map { it.key })
  }

  fun command(action: String, key: String, value: Long, flag: Boolean) {
    if (action == "refresh") {
      controls.expireIfNeeded()
      publish(false)
      return
    }
    val index = if (key.isEmpty()) -1 else entries.indexOfFirst { it.key == key }
    if (key.isNotEmpty() && index < 0) return
    if (action == "resume" || action == "playEntry") VideoSession.active?.stop()
    edit(action in listOf("move", "remove", "shuffle")) {
      when (action) {
        "playEntry" -> { queue.jumpToItem(index); player.play() }
        "move" -> {
          move(index, value.toInt().coerceIn(0, entries.lastIndex))
          if (!shuffled) { original.clear(); original.addAll(entries.map { it.key }) }
        }
        "remove" -> {
          val removingActive = id == key
          val successor = if (removingActive) removalTarget(index, entries.size) else -1
          if (removingActive && index == entries.lastIndex) player.pause()
          entries.removeAt(index)
          original.remove(key)
          queue.remove(index)
          if (successor >= 0 && (player.currentMediaItemIndex != successor || player.playbackState == Player.STATE_ENDED)) {
            queue.jumpToItem(successor)
          }
        }
        "shuffle" -> shuffle()
        "repeat" -> player.repeatMode = when (player.repeatMode) {
          Player.REPEAT_MODE_OFF -> Player.REPEAT_MODE_ALL
          Player.REPEAT_MODE_ALL -> Player.REPEAT_MODE_ONE
          else -> Player.REPEAT_MODE_OFF
        }
        "crossfade" -> crossfade = value.toInt().coerceIn(0, 10)
        "gain" -> replayGain = flag
        "seek" -> if (key == id) {
          controls.seek(value)
          player.seekTo(value.coerceIn(0, entries[index].duration))
        }
        "resume" -> {
          controls.expireIfNeeded()
          if (player.playbackState == Player.STATE_ENDED) player.seekTo(0)
          queue.play()
        }
        "pause" -> player.pause()
        "next" -> queue.next()
        "previous" -> queue.previous()
        else -> if (key == id) controls.command(action, value, flag)
      }
    }
  }

  override fun onPlayWhenReadyChanged(playWhenReady: Boolean, reason: Int) {
    if (playWhenReady) VideoSession.active?.stop()
    if (!playWhenReady && reason == Player.PLAY_WHEN_READY_CHANGE_REASON_END_OF_MEDIA_ITEM) {
      controls.reachedEnd()
    }
  }

  override fun onEvents(sender: Player, events: Player.Events) {
    if (events.containsAny(Player.EVENT_IS_PLAYING_CHANGED, Player.EVENT_POSITION_DISCONTINUITY,
        Player.EVENT_PLAYBACK_PARAMETERS_CHANGED, Player.EVENT_MEDIA_ITEM_TRANSITION,
        Player.EVENT_PLAY_WHEN_READY_CHANGED, Player.EVENT_PLAYBACK_STATE_CHANGED,
        Player.EVENT_TIMELINE_CHANGED, Player.EVENT_PLAYER_ERROR)) {
      if (events.contains(Player.EVENT_PLAYBACK_STATE_CHANGED) && player.playbackState == Player.STATE_ENDED) {
        controls.reachedEnd()
      }
      update()
    }
  }

  private fun close() {
    if (restored) persist(false)
    player.removeListener(this)
    controls.close()
    mixer.close()
    scope.cancel()
    store.shutdown()
  }

  companion object {
    fun removalTarget(index: Int, count: Int) = minOf(index, count - 2)

    var current: PlaybackSession? = null
      private set
    var observer: ((WritableMap) -> Unit)? = null
    var playObserver: ((WritableMap) -> Unit)? = null
    fun install() {
      var pending: BoundaryMixer? = null
      MusicService.renderers = { context ->
        BoundaryMixer(context.applicationContext).also { pending = it }.renderers()
      }
      MusicService.onPlayerReady = { service, queue ->
        current = PlaybackSession(service, queue, checkNotNull(pending))
        pending = null
      }
      MusicService.onPlayerReleased = { service ->
        VideoSession.active?.takeIf { it.service === service }?.stop(destroying = true)
        if (current?.service === service) {
          current?.close()
          current = null
        }
      }
    }
  }
}
