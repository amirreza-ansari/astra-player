package com.astra.offlineplayer.video

import android.media.AudioManager
import android.os.Build
import android.provider.Settings
import android.view.*
import android.view.accessibility.AccessibilityManager
import kotlin.math.abs
import kotlin.math.hypot
import kotlin.math.roundToInt
import kotlin.math.roundToLong

internal class VideoLevels(private val activity: VideoActivity) {
  private val audio = activity.getSystemService(AudioManager::class.java)
  private val stream = AudioManager.STREAM_MUSIC
  private val original = activity.window.attributes.screenBrightness
  private var brightnessOverride: Float? = null
  private var minimum = 0
  private var range = 1
  private var current = 0
  private var requested = -1
  var fixed = false
    private set

  fun readVolume(): Float {
    fixed = audio.isVolumeFixed
    minimum = if (Build.VERSION.SDK_INT >= 28) audio.getStreamMinVolume(stream) else 0
    range = (audio.getStreamMaxVolume(stream) - minimum).coerceAtLeast(1)
    current = audio.getStreamVolume(stream)
    requested = current
    return (current - minimum).toFloat() / range
  }
  val brightness get(): Float = brightnessOverride ?: original.takeIf { it >= 0f } ?:
    (Settings.System.getInt(activity.contentResolver, Settings.System.SCREEN_BRIGHTNESS, 128) / 255f).coerceIn(.02f, 1f)

  fun volume(level: Float): Float {
    val next = minimum + (level.coerceIn(0f, 1f) * range).roundToInt()
    if (!fixed && next != requested) {
      requested = next
      try {
        audio.setStreamVolume(stream, next, 0)
        current = audio.getStreamVolume(stream)
      } catch (_: SecurityException) {
        fixed = true
      }
    }
    return (current - minimum).toFloat() / range
  }

  fun brightness(level: Float?): Float {
    brightnessOverride = level?.coerceIn(.02f, 1f)
    visible(true)
    return brightness
  }

  fun visible(watching: Boolean) {
    val window = activity.window
    val level = if (watching) brightnessOverride ?: original else original
    if (window.attributes.screenBrightness != level) window.attributes = window.attributes.apply { screenBrightness = level }
  }
}

internal class VideoGestures(
  private val activity: VideoActivity, private val live: VideoSession, private val view: View,
  private val zoom: VideoZoom, private val levels: VideoLevels, private val tap: () -> Unit,
  private val preview: (Long) -> Unit,
  private val feedback: (Glyph, String, Float?) -> Unit, private val finished: () -> Unit,
) : View.OnTouchListener {
  private enum class Mode { IDLE, TAP, VOLUME, BRIGHTNESS, SEEK, PINCH, BOOST, IGNORE }
  private var mode = Mode.IDLE
  private val config = ViewConfiguration.get(activity)
  private val accessibility = activity.getSystemService(AccessibilityManager::class.java)
  private val player = live.player
  private var downX = 0f
  private var downY = 0f
  private var initial = 0f
  private var initialTime = 0L
  private var target = 0L
  private var seekPixels = 0f
  private var previousX = 0f
  private var lastSkip = 0L
  private var accumulated = 0
  private var speed = 1f
  private var tapX = 0f
  private var tapY = 0f
  private var waiting = false
  private var second = false
  private val single = Runnable {
    waiting = false
    tap()
    finished()
  }
  private val hold = Runnable {
    if (mode == Mode.TAP && player.isPlaying) {
      mode = Mode.BOOST
      speed = player.playbackParameters.speed
      player.setPlaybackSpeed(2f)
      view.performHapticFeedback(HapticFeedbackConstants.LONG_PRESS)
      feedback(Glyph.SPEED, "2×", null)
    }
  }
  val active get() = mode != Mode.IDLE || waiting

  private fun finishBoost() {
    if (mode == Mode.BOOST && live === VideoSession.active) player.setPlaybackSpeed(speed)
  }

  fun cancel() {
    view.removeCallbacks(single)
    view.removeCallbacks(hold)
    waiting = false
    accumulated = 0
    finishBoost()
    mode = Mode.IDLE
  }

  private fun pinch(event: MotionEvent, start: Boolean) {
    if (!zoom.ready) return
    val x = (event.getX(0) + event.getX(1)) / 2f
    val y = (event.getY(0) + event.getY(1)) / 2f
    val span = hypot(event.getX(0) - event.getX(1), event.getY(0) - event.getY(1))
    if (start) zoom.begin(x, y, span) else {
      val before = zoom.percent
      zoom.transform(x, y, span)
      if (before != 100 && zoom.percent == 100) view.performHapticFeedback(HapticFeedbackConstants.CLOCK_TICK)
    }
    feedback(Glyph.FIT, "${zoom.percent}%", null)
  }

  private fun move(event: MotionEvent) {
    if (view.width <= 0 || view.height <= 0) return
    if (mode == Mode.PINCH && event.pointerCount == 2) return pinch(event, false)
    val dx = event.x - downX
    val dy = downY - event.y
    if (mode == Mode.TAP) {
      if (hypot(dx, dy) < config.scaledTouchSlop) return
      view.removeCallbacks(hold)
      mode = when {
        abs(dx) > abs(dy) && player.duration > 0 && player.isCurrentMediaItemSeekable -> Mode.SEEK
        abs(dx) > abs(dy) -> Mode.IGNORE
        downX < view.width / 2f -> Mode.VOLUME
        else -> Mode.BRIGHTNESS
      }
      initial = when (mode) {
        Mode.VOLUME -> levels.readVolume()
        Mode.BRIGHTNESS -> levels.brightness
        else -> 0f
      }
    }
    val level = initial + dy / (view.height * .72f)
    when (mode) {
      Mode.VOLUME -> if (levels.fixed) {
        feedback(Glyph.SOUND, activity.words("Fixed volume", "صدای ثابت"), null)
      } else {
        val value = levels.volume(level)
        feedback(if (value == 0f) Glyph.MUTE else Glyph.SOUND, "${(value * 100).roundToInt()}%", value)
      }
      Mode.BRIGHTNESS -> {
        val value = levels.brightness(level)
        feedback(Glyph.SUN, "${(value * 100).roundToInt()}%", value)
      }
      Mode.SEEK -> {
        val duration = player.duration
        if (duration <= 0) return
        val fine = dy > activity.dp(64)
        seekPixels += (event.x - previousX) * if (fine) .1f else 1f
        previousX = event.x
        val distance = (seekPixels / view.width * minOf(duration, 120000L)).roundToLong()
        target = (initialTime + distance).coerceIn(0L, duration)
        val delta = target - initialTime
        preview(target)
        feedback(if (delta < 0) Glyph.REWIND else Glyph.FORWARD,
          clock(target) + (if (delta < 0) "  −" else "  +") + clock(abs(delta)) +
            (if (fine) "  ⅒×" else ""), null)
      }
      else -> Unit
    }
  }

  private fun onTap(time: Long) {
    if (!second) {
      tapX = downX
      tapY = downY
      waiting = true
      view.postDelayed(single, ViewConfiguration.getDoubleTapTimeout().toLong())
    } else if (player.isCurrentMediaItemSeekable) {
      val left = downX < view.width / 2f
      val seconds = if (left) -live.backSeconds else live.forwardSeconds
      live.skip(seconds)
      accumulated += abs(seconds)
      lastSkip = time
      feedback(if (left) Glyph.REWIND else Glyph.FORWARD,
        (if (left) "−" else "+") + accumulated + activity.words(" s", " ثانیه"), null)
    } else {
      tap()
    }
  }

  override fun onTouch(surface: View, event: MotionEvent): Boolean {
    if (accessibility.isTouchExplorationEnabled) return false
    when (event.actionMasked) {
      MotionEvent.ACTION_DOWN -> {
        downX = event.x
        downY = event.y
        previousX = downX
        seekPixels = 0f
        initialTime = player.currentPosition
        val repeating = accumulated > 0 && event.eventTime - lastSkip <= 600
        second = (waiting || repeating) && hypot(tapX - downX, tapY - downY) <= config.scaledDoubleTapSlop &&
          (tapX < view.width / 2f) == (downX < view.width / 2f)
        if (!repeating || !second) accumulated = 0
        if (waiting && !second) single.run()
        view.removeCallbacks(single)
        waiting = false
        mode = Mode.TAP
        if (!second) view.postDelayed(hold, ViewConfiguration.getLongPressTimeout().toLong())
      }
      MotionEvent.ACTION_POINTER_DOWN -> {
        view.removeCallbacks(hold)
        finishBoost()
        mode = if (event.pointerCount == 2 && zoom.ready) Mode.PINCH else Mode.IGNORE
        if (mode == Mode.PINCH) pinch(event, true)
      }
      MotionEvent.ACTION_POINTER_UP -> mode = Mode.IGNORE
      MotionEvent.ACTION_MOVE -> move(event)
      MotionEvent.ACTION_UP -> {
        view.removeCallbacks(hold)
        when (mode) {
          Mode.TAP -> onTap(event.eventTime)
          Mode.SEEK -> if (player.isCurrentMediaItemSeekable && player.duration > 0)
            player.seekTo(target.coerceIn(0L, player.duration))
          Mode.BOOST -> finishBoost()
          else -> Unit
        }
        mode = Mode.IDLE
        finished()
      }
      MotionEvent.ACTION_CANCEL -> { cancel(); finished() }
    }
    return true
  }
}
