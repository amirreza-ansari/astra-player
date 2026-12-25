@file:androidx.annotation.OptIn(androidx.media3.common.util.UnstableApi::class)

package com.astra.offlineplayer.video

import android.content.pm.ActivityInfo
import android.content.res.ColorStateList
import android.view.View
import android.widget.SeekBar
import androidx.media3.common.C
import kotlin.math.roundToInt

internal fun speedLabel(speed: Float) = speed.toString().removeSuffix(".0") + "×"

internal class VideoMenus(
  private val activity: VideoActivity, private val live: VideoSession,
  private val tracks: VideoTracks, private val levels: VideoLevels, private val zoom: VideoZoom,
  private val listen: () -> Unit, private val reopen: () -> Unit, private val refresh: () -> Unit,
) {
  private val sheets = activity.sheets
  private val player = live.player
  private fun tr(english: String, persian: String) = activity.words(english, persian)
  private val sizes = listOf(tr("Fit · Full frame", "متناسب · کل تصویر"),
    tr("Cover · 100%", "پوشش · ۱۰۰٪"), tr("Stretch", "کشیده"))

  fun more() {
    sheets.show(tr("Player settings", "تنظیمات پخش‌کننده")) {
      action(if (live.listening) tr("Watch video", "نمایش ویدیو") else tr("Listen only", "فقط صدا"),
        if (live.listening) Glyph.DISPLAY else Glyph.HEADPHONES, enabled = live.listening || live.hasAudio) {
        switchMode()
      }
      action(tr("Playback", "پخش"), Glyph.SPEED) { playback() }
      action(tr("Start over", "پخش از ابتدا"), Glyph.REPLAY, enabled = player.isCurrentMediaItemSeekable) {
        player.seekTo(0)
        player.play()
      }
      action(tr("Audio tracks", "مسیرهای صوتی"), Glyph.SOUND) { tracks.choose(C.TRACK_TYPE_AUDIO) }
      if (!live.listening) {
        action(tr("Subtitles", "زیرنویس"), Glyph.CAPTIONS) { tracks.choose(C.TRACK_TYPE_TEXT) }
        action(tr("Display", "نمایش"), Glyph.DISPLAY) { display() }
        action(tr("Gestures", "حرکت‌های لمسی"), Glyph.GESTURE) { guide() }
      }
      action(tr("Stop playback", "توقف پخش"), Glyph.STOP) { live.stop() }
    }
  }

  fun switchMode() {
    if (live.file.durable || live.listening) listen()
    else sheets.show(tr("Listen only", "فقط صدا")) {
      note(tr("Reopen this video from Files to keep listening with your screen locked.",
        "برای شنیدن با صفحهٔ قفل، ویدیو را دوباره از انتخابگر فایل باز کنید."))
      action(tr("Open file", "باز کردن فایل"), Glyph.HEADPHONES, action = reopen)
    }
  }

  fun speed() {
    val speeds = listOf(.25f, .5f, .75f, 1f, 1.25f, 1.5f, 1.75f, 2f, 2.5f, 3f)
    sheets.choose(tr("Playback speed", "سرعت پخش"), speeds.map(::speedLabel),
      speeds.indexOf(player.playbackParameters.speed)) { player.setPlaybackSpeed(speeds[it]) }
  }

  private fun playback() {
    sheets.show(tr("Playback", "پخش")) {
      action(tr("Speed", "سرعت") + "  ·  " + speedLabel(player.playbackParameters.speed), Glyph.SPEED) { speed() }
      action(tr("Skip back", "پرش به عقب") + "  ·  ${live.backSeconds}" + tr(" s", " ثانیه"), Glyph.REWIND) { skip(false) }
      action(tr("Skip forward", "پرش به جلو") + "  ·  ${live.forwardSeconds}" + tr(" s", " ثانیه"), Glyph.FORWARD) { skip(true) }
      val mediaVolume = levels.readVolume()
      if (levels.fixed) note(tr("Volume is fixed on this device.", "صدای دستگاه ثابت است."))
      else slider(tr("Media volume", "صدای رسانه"), mediaVolume, levels::volume)
    }
  }

  private fun skip(forward: Boolean) {
    val values = listOf(5, 10, 15, 30, 60)
    val current = if (forward) live.forwardSeconds else live.backSeconds
    sheets.choose(if (forward) tr("Skip forward", "پرش به جلو") else tr("Skip back", "پرش به عقب"),
      values.map { it.toString() + tr(" seconds", " ثانیه") }, values.indexOf(current)) { index ->
      if (forward) live.forwardSeconds = values[index] else live.backSeconds = values[index]
      activity.videoSettings().edit().putInt("back", live.backSeconds).putInt("forward", live.forwardSeconds).apply()
      refresh()
    }
  }

  private fun OrbitSheets.Content.slider(title: String, initial: Float, change: (Float) -> Float) {
    val label = activity.label(15, true).apply { setPadding(activity.dp(16), activity.dp(16), 0, 0) }
    fun show(level: Float) { label.text = "$title  ·  ${(level * 100).roundToInt()}%" }
    show(initial)
    body.addView(label)
    body.addView(SeekBar(activity).apply {
      contentDescription = title
      progressTintList = ColorStateList.valueOf(sheets.accent)
      thumbTintList = progressTintList
      layoutDirection = View.LAYOUT_DIRECTION_LTR
      max = 100
      progress = (initial * max).roundToInt()
      setOnSeekBarChangeListener(object : SeekBar.OnSeekBarChangeListener {
        override fun onProgressChanged(bar: SeekBar, value: Int, user: Boolean) {
          if (user) show(change(value / 100f))
        }
        override fun onStartTrackingTouch(bar: SeekBar) = Unit
        override fun onStopTrackingTouch(bar: SeekBar) = Unit
      })
    }, -1, activity.dp(52))
  }

  fun sizing() {
    sheets.choose(tr("Video size", "اندازه ویدیو"), sizes, zoom.framing.ordinal) {
      zoom.select(Framing.entries[it])
      refresh()
    }
  }

  private fun display() {
    sheets.show(tr("Display", "نمایش")) {
      action(tr("Video size", "اندازه ویدیو") + "  ·  ${zoom.percent}%", Glyph.FIT) { sizing() }
      action(tr("Orientation", "جهت صفحه"), Glyph.DISPLAY) {
        val modes = listOf(ActivityInfo.SCREEN_ORIENTATION_UNSPECIFIED, ActivityInfo.SCREEN_ORIENTATION_SENSOR_LANDSCAPE,
          ActivityInfo.SCREEN_ORIENTATION_SENSOR_PORTRAIT)
        sheets.choose(tr("Orientation", "جهت صفحه"),
          listOf(tr("Auto", "خودکار"), tr("Landscape", "افقی"), tr("Portrait", "عمودی")),
          modes.indexOf(activity.requestedOrientation)) { activity.requestedOrientation = modes[it] }
      }
      action(if (activity.immersive) tr("Show system bars", "نمایش نوارهای سیستم")
        else tr("Hide system bars", "پنهان کردن نوارهای سیستم"), Glyph.FIT) {
        activity.immersive = !activity.immersive
      }
      slider(tr("Brightness", "روشنایی"), levels.brightness, levels::brightness)
      action(tr("Use system brightness", "روشنایی سیستم"), Glyph.SUN) { levels.brightness(null) }
    }
  }

  fun guide() {
    sheets.show(tr("Player gestures", "حرکت‌های پخش‌کننده")) {
      note(tr("Swipe up or down on the left for volume, or on the right for brightness.",
        "سمت چپ برای صدا و سمت راست برای روشنایی، به بالا یا پایین بکشید."))
      note(tr("Pinch to zoom. 100% covers the screen. Drag with two fingers to move the picture.",
        "با دو انگشت بزرگ‌نمایی کنید. ۱۰۰٪ صفحه را می‌پوشاند. با دو انگشت تصویر را جابه‌جا کنید."))
      note(tr("Swipe sideways to seek. Slide up while seeking for fine control. Tap twice or more on either side to skip.",
        "برای جابه‌جایی افقی بکشید و برای دقت بیشتر انگشت را به بالا ببرید. برای پرش دو بار یا بیشتر در هر سمت ضربه بزنید."))
      note(tr("Hold to play at 2×. Release to return to your speed.",
        "برای پخش با سرعت ۲ برابر نگه دارید. با رها کردن به سرعت قبلی برمی‌گردید."))
      action(tr("Got it", "متوجه شدم"), Glyph.CHECK) {}
    }
  }
}
