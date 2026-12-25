@file:androidx.annotation.OptIn(androidx.media3.common.util.UnstableApi::class)

package com.astra.offlineplayer.video

import android.app.PendingIntent
import android.content.Intent
import android.os.Looper
import android.os.SystemClock
import android.util.Log
import androidx.media3.common.*
import androidx.media3.datasource.DataSource
import androidx.media3.datasource.DataSpec
import androidx.media3.datasource.DefaultDataSource
import androidx.media3.exoplayer.source.DefaultMediaSourceFactory
import androidx.media3.exoplayer.*
import androidx.media3.exoplayer.analytics.AnalyticsListener
import androidx.media3.exoplayer.DecoderCounters
import com.doublesymmetry.trackplayer.service.MusicService

internal class VideoSession(val service: MusicService, val file: VideoFile, var following: List<VideoChoice>) : Player.Listener {
  var owner: VideoActivity? = null
  var resumeNotice = false
  var framing = Framing.FIT
  var magnification = 1f
  @Volatile var delayMs = 0L
  val sidecars = java.util.concurrent.CopyOnWriteArrayList<java.io.File>()
  var pendingCaption: MediaItem.SubtitleConfiguration? = null
  private val factory = DefaultRenderersFactory(service)
  private val renderers = RenderersFactory { handler, video, audio, text, metadata ->
    factory.createRenderers(handler, video, audio, text, metadata).map { renderer ->
      if (renderer.trackType != C.TRACK_TYPE_TEXT) renderer
      else object : ForwardingRenderer(renderer) {
        override fun render(positionUs: Long, elapsedRealtimeUs: Long) {
          super.render(positionUs - delayMs * 1000, elapsedRealtimeUs)
        }
      }
    }.toTypedArray()
  }
  private val localSources = DataSource.Factory {
    val source = DefaultDataSource.Factory(service).createDataSource()
    object : DataSource by source {
      override fun open(dataSpec: DataSpec): Long {
        if (dataSpec.uri != file.uri && sidecars.none { android.net.Uri.fromFile(it) == dataSpec.uri }) {
          throw java.io.IOException("Only the selected local media is readable")
        }
        return source.open(dataSpec)
      }
    }
  }
  val player = ExoPlayer.Builder(service, renderers)
    .setMediaSourceFactory(DefaultMediaSourceFactory(localSources))
    .setAudioAttributes(AudioAttributes.Builder().setUsage(C.USAGE_MEDIA)
      .setContentType(C.AUDIO_CONTENT_TYPE_MOVIE).build(), true)
    .setHandleAudioBecomingNoisy(true).setWakeMode(C.WAKE_MODE_LOCAL).build()
  var listening = false
    private set
  var visible = false
  var changed: (() -> Unit)? = null
  var tick: (() -> Unit)? = null
  private var checkpointAt = 0L
  private var pulse: PlayerMessage? = null
  private var prepared = false
  private val settings = service.videoSettings()
  var backSeconds = settings.getInt("back", 10)
  var forwardSeconds = settings.getInt("forward", 10)
  private val sessionPlayer = object : ForwardingPlayer(player) {
    override fun play() { if (visible || listening) super.play() }
    override fun setPlayWhenReady(value: Boolean) {
      if (!value || visible || listening) super.setPlayWhenReady(value)
    }
    override fun seekBack() = skip(-backSeconds)
    override fun seekForward() = skip(forwardSeconds)
    override fun getSeekBackIncrement() = backSeconds * 1000L
    override fun getSeekForwardIncrement() = forwardSeconds * 1000L
  }

  fun start(position: Long, autoplay: Boolean) {
    active?.stop()
    active = this
    observer?.invoke("watching")
    val reopen = Intent(service, VideoActivity::class.java).setAction(VideoActivity.RECONNECT).setData(file.uri)
      .addFlags(Intent.FLAG_ACTIVITY_SINGLE_TOP or Intent.FLAG_ACTIVITY_CLEAR_TOP)
    val activity = PendingIntent.getActivity(service, 1, reopen,
      PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE)
    service.useVideo(sessionPlayer, activity)
    player.addListener(this)
    player.addAnalyticsListener(object : AnalyticsListener {
      override fun onVideoDisabled(eventTime: AnalyticsListener.EventTime, decoderCounters: DecoderCounters) {
        Log.i("AstraVideo", "Video renderer disabled; rendered=${decoderCounters.renderedOutputBufferCount}")
      }
      override fun onVideoDecoderReleased(eventTime: AnalyticsListener.EventTime, decoderName: String) {
        Log.i("AstraVideo", "Video decoder released: $decoderName")
      }
      override fun onVideoDecoderInitialized(eventTime: AnalyticsListener.EventTime, decoderName: String,
        initializedTimestampMs: Long, initializationDurationMs: Long) {
        Log.i("AstraVideo", "Video decoder initialized: $decoderName")
      }
    })
    player.setMediaItem(MediaItem.Builder().setUri(file.uri).setMediaId(file.uri.toString())
      .setMediaMetadata(metadata()).build(), position)
    player.prepare()
    if (autoplay && visible) player.play()
  }

  private fun metadata() = MediaMetadata.Builder().setTitle(file.title)
    .setArtist(service.words(if (listening) "Listen Only" else "Watching video",
      if (listening) "فقط صدا" else "در حال نمایش ویدیو")).build()

  fun switchMode() {
    if (!listening && (!file.durable || !hasAudio)) return
    listening = !listening
    observer?.invoke(if (listening) "listening" else "watching")
    player.trackSelectionParameters = player.trackSelectionParameters.buildUpon()
      .setTrackTypeDisabled(C.TRACK_TYPE_VIDEO, listening).build()
    if (listening) player.clearVideoSurface()
    player.currentMediaItem?.let {
      player.replaceMediaItem(0, it.buildUpon().setMediaMetadata(metadata()).build())
    }
    changed?.invoke()
  }

  val hasAudio get() = player.currentTracks.isTypeSupported(C.TRACK_TYPE_AUDIO)

  fun skip(seconds: Int) {
    if (!player.isCurrentMediaItemSeekable) return
    val end = player.duration.takeIf { it > 0 } ?: Long.MAX_VALUE
    player.seekTo((player.currentPosition + seconds * 1000L).coerceIn(0, end))
  }

  fun save() {
    if (prepared && player.playerError == null && player.playbackState != Player.STATE_IDLE) {
      service.record(file, player.currentPosition, player.duration, player.playbackState == Player.STATE_ENDED)
      checkpointAt = SystemClock.elapsedRealtime()
    }
  }

  fun schedule() {
    pulse?.cancel()
    if (!player.isPlaying) return
    val next = player.currentPosition + if (tick == null) 5000 else 500
    if (player.duration > 0 && next >= player.duration) return
    pulse = player.createMessage { _, _ ->
      if (active === this) {
        pulse = null
        if (SystemClock.elapsedRealtime() - checkpointAt >= 5000) save()
        tick?.invoke()
        schedule()
      }
    }.setLooper(Looper.getMainLooper()).setPosition(next).send()
  }

  override fun onEvents(sender: Player, events: Player.Events) {
    if (active !== this) return
    pendingCaption?.let { caption ->
      for (group in player.currentTracks.groups.asReversed().filter { it.type == C.TRACK_TYPE_TEXT }) {
        val index = (0 until group.length).firstOrNull {
          val format = group.getTrackFormat(it)
          format.id == caption.id || format.label == caption.label
        }
        if (index != null) {
          select(group, index)
          break
        }
      }
    }
    if (player.playbackState == Player.STATE_READY || player.playbackState == Player.STATE_ENDED) prepared = true
    if (events.contains(Player.EVENT_PLAYBACK_STATE_CHANGED) && player.playbackState == Player.STATE_ENDED) {
      observer?.invoke("ended")
    }
    if (events.containsAny(Player.EVENT_IS_PLAYING_CHANGED, Player.EVENT_POSITION_DISCONTINUITY,
        Player.EVENT_PLAYBACK_STATE_CHANGED, Player.EVENT_PLAY_WHEN_READY_CHANGED)) {
      if (!player.playWhenReady || player.playbackState == Player.STATE_ENDED) save()
      schedule()
    }
    changed?.invoke()
  }

  fun stop(destroying: Boolean = false) {
    if (active !== this) return
    save()
    active = null
    observer?.invoke("stopped")
    owner = null
    pulse?.cancel()
    player.removeListener(this)
    player.pause()
    if (!destroying) service.useVideo(null)
    player.release()
    if (sidecars.isNotEmpty()) java.util.concurrent.ForkJoinPool.commonPool().execute {
      sidecars.forEach { it.delete() }
    }
    changed?.invoke()
    changed = null
    tick = null
  }

  companion object {
    @Volatile var observer: ((String) -> Unit)? = null
    var active: VideoSession? = null
      private set
  }
}

internal fun android.content.Context.words(english: String, persian: String) =
  if (resources.configuration.locales[0].language == "fa") persian else english
