@file:androidx.annotation.OptIn(androidx.media3.common.util.UnstableApi::class)

package com.astra.offlineplayer.video

import android.content.res.ColorStateList
import android.graphics.Color
import android.graphics.drawable.GradientDrawable
import android.text.TextUtils
import android.view.*
import android.view.ViewGroup.LayoutParams.MATCH_PARENT
import android.view.ViewGroup.LayoutParams.WRAP_CONTENT
import android.view.accessibility.AccessibilityManager
import android.widget.*
import androidx.activity.OnBackPressedCallback
import androidx.core.view.*
import androidx.media3.common.C
import androidx.media3.common.Player
import androidx.media3.ui.PlayerView
import androidx.media3.ui.SubtitleView

internal class VideoControls(
  private val activity: VideoActivity, private val live: VideoSession,
  addSubtitle: () -> Unit, reopen: () -> Unit,
) {
  private val player = live.player
  private val sheets = activity.sheets
  private val accessibility = activity.getSystemService(AccessibilityManager::class.java)
  private fun tr(english: String, persian: String) = activity.words(english, persian)
  private fun dp(value: Int) = activity.dp(value)
  private fun row() = LinearLayout(activity).apply { gravity = Gravity.CENTER }
  private fun slot(width: Int, height: Int, alignment: Int) = FrameLayout.LayoutParams(width, height, alignment)
  private fun button(icon: Glyph, title: String, orbit: Boolean = false, action: () -> Unit) =
    OrbitButton(activity, icon, orbit).apply {
      contentDescription = title
      setOnClickListener { action(); postpone() }
    }

  val root = FrameLayout(activity).apply {
    setBackgroundColor(Color.BLACK)
    isMotionEventSplittingEnabled = false
  }
  private val picture = PlayerView(activity).apply {
    useController = false
    subtitleView?.isVisible = false
    isFocusable = false
    importantForAccessibility = View.IMPORTANT_FOR_ACCESSIBILITY_NO_HIDE_DESCENDANTS
  }
  private val zoom = VideoZoom(picture, live.framing, live.magnification)
  private val levels = VideoLevels(activity)
  private val captions = SubtitleView(activity)
  private val tracks = VideoTracks(activity, live, captions, addSubtitle)
  private val menus = VideoMenus(activity, live, tracks, levels, zoom, ::switchMode, reopen, ::refresh)
  private val interaction = View(activity)
  private val preview = VideoPreview(activity, live.file.uri)
  private val gestures = VideoGestures(activity, live, interaction, zoom, levels,
    { show(!shown) }, ::previewAt, ::feedback, ::finishGesture)
  private val overlay = object : FrameLayout(activity) {
    override fun dispatchTouchEvent(event: MotionEvent): Boolean {
      if (!shown && !locked) return false
      if (event.actionMasked == MotionEvent.ACTION_DOWN) {
        stopHiding()
        touchingControls = true
      }
      val handled = super.dispatchTouchEvent(event)
      if (!handled || event.actionMasked == MotionEvent.ACTION_UP || event.actionMasked == MotionEvent.ACTION_CANCEL) {
        touchingControls = false
        postpone()
      }
      return handled
    }
  }
  private val header = row()
  private val transport = row().apply { layoutDirection = View.LAYOUT_DIRECTION_LTR }
  private val panel = LinearLayout(activity).apply { orientation = LinearLayout.VERTICAL }
  private val tools = row()
  private val ending = row()
  private val startOver = activity.label(14, true).apply {
    gravity = Gravity.CENTER
    text = tr("Start over", "پخش از ابتدا")
    isFocusable = true
    isVisible = live.resumeNotice
    maxLines = 1
    ellipsize = TextUtils.TruncateAt.END
    setOnClickListener {
      dismissResume()
      player.seekTo(0)
      player.play()
    }
  }
  private val next = activity.label(15, true).apply {
    gravity = Gravity.CENTER
    maxLines = 1
    ellipsize = TextUtils.TruncateAt.END
    setPadding(dp(14), 0, dp(14), 0)
    isFocusable = true
    setOnClickListener { activity.playNext() }
  }
  private val title = activity.label(17, true).apply {
    text = live.file.title
    textDirection = View.TEXT_DIRECTION_FIRST_STRONG
    maxLines = 1
    ellipsize = TextUtils.TruncateAt.END
    setPadding(dp(8), 0, dp(8), 0)
  }
  private val elapsed = activity.label(13, true)
  private val remaining = activity.label(13)
  private val seek = object : SeekBar(activity) {
    override fun onTouchEvent(event: MotionEvent): Boolean {
      if (event.actionMasked == MotionEvent.ACTION_CANCEL) dragging = false
      return super.onTouchEvent(event)
    }
  }.apply {
    layoutDirection = View.LAYOUT_DIRECTION_LTR
    contentDescription = tr("Seek", "جابه‌جایی در ویدیو")
    max = 10000
    splitTrack = false
  }
  private val spinner = ProgressBar(activity).apply { isVisible = false }
  private var dragging = false
  private var touchingControls = false
  private var shown = true
  private var locked = false
  private var pip = false
  private var foreground = true
  private var disposed = false
  private var hideScheduled = false
  private val explorationChanged = AccessibilityManager.TouchExplorationStateChangeListener {
    if (!disposed && foreground && !pip) {
      cancelInteractions()
      show(true)
    }
  }
  private var wasListening = false
  private val unlock = button(Glyph.UNLOCK, tr("Unlock", "باز کردن قفل")) { lock(false) }
  private val play = button(Glyph.PLAY, tr("Play", "پخش"), true) {
    if (player.playWhenReady && player.playbackState != Player.STATE_ENDED) player.pause()
    else {
      if (player.playbackState == Player.STATE_ENDED) player.seekTo(0)
      player.play()
    }
  }
  private val back = button(Glyph.REWIND, "") { live.skip(-live.backSeconds) }
  private val forward = button(Glyph.FORWARD, "") { live.skip(live.forwardSeconds) }
  private val speed = activity.label(15, true).apply {
    gravity = Gravity.CENTER
    layoutDirection = View.LAYOUT_DIRECTION_LTR
    isFocusable = true
    background = activity.touchSurface(Color.WHITE.opacity(26))
    setOnClickListener { menus.speed() }
  }
  private val subs = button(Glyph.CAPTIONS, tr("Subtitles", "زیرنویس")) { tracks.choose(C.TRACK_TYPE_TEXT) }
  private val size = button(Glyph.FIT, tr("Video size", "اندازه ویدیو")) { menus.sizing() }
  private val pipButton = button(Glyph.PIP, tr("Picture in picture", "تصویر در تصویر")) { activity.enterMiniPlayer() }
  private val listen = button(Glyph.HEADPHONES, tr("Listen only", "فقط صدا")) { menus.switchMode() }
  private val stop = button(Glyph.STOP, tr("Stop", "توقف")) { live.stop() }
  private val listeningArt = ListeningOrbit(activity)
  private var guideTip: View? = null
  private val hud = LinearLayout(activity).apply {
    orientation = LinearLayout.VERTICAL
    gravity = Gravity.CENTER
    background = activity.pill(Color.BLACK.opacity(202), 22)
    setPadding(dp(12), dp(6), dp(16), dp(10))
    isVisible = false
    layoutDirection = View.LAYOUT_DIRECTION_LTR
  }
  private val indicator = OrbitButton(activity, Glyph.SOUND).apply {
    background = null
    isClickable = false
    isFocusable = false
    importantForAccessibility = View.IMPORTANT_FOR_ACCESSIBILITY_NO
  }
  private val value = activity.label(21, true).apply {
    gravity = Gravity.CENTER
    textDirection = View.TEXT_DIRECTION_LTR
  }
  private val gauge = ProgressBar(activity, null, android.R.attr.progressBarStyleHorizontal).apply {
    max = 100
    progressBackgroundTintList = ColorStateList.valueOf(Color.WHITE.opacity(64))
  }
  private val hide = Runnable {
    hideScheduled = false
    if (mayHide()) show(false)
  }
  private val dismissHud = Runnable {
    preview.clear()
    fade(hud, false)
    if (shown && !locked && !pip) fade(transport, true)
  }
  private val callback = object : OnBackPressedCallback(true) {
    override fun handleOnBackPressed() {
      if (locked) unlock.requestFocus() else activity.finish()
    }
  }

  init {
    accessibility.addTouchExplorationStateChangeListener(explorationChanged)
    activity.onBackPressedDispatcher.addCallback(activity, callback)
    root.addView(picture)
    root.addView(listeningArt)
    root.addView(interaction)
    root.addView(captions)
    root.addView(overlay)
    root.addView(spinner, slot(dp(30), dp(30), Gravity.CENTER).apply {
      topMargin = dp(112)
    })
    interaction.setOnTouchListener(gestures)
    interaction.importantForAccessibility = View.IMPORTANT_FOR_ACCESSIBILITY_NO
    ViewCompat.setOnApplyWindowInsetsListener(root) { _, windowInsets ->
      val safe = windowInsets.getInsets(WindowInsetsCompat.Type.systemBars() or WindowInsetsCompat.Type.displayCutout())
      overlay.setPadding(safe.left, safe.top, safe.right, safe.bottom)
      adapt()
      positionCaptions()
      windowInsets
    }
    header.background = GradientDrawable(GradientDrawable.Orientation.TOP_BOTTOM,
      intArrayOf(Color.BLACK.opacity(212), Color.BLACK.opacity(127), Color.TRANSPARENT))
    header.setPadding(dp(8), dp(6), dp(8), dp(20))
    header.addView(button(Glyph.BACK, tr("Back", "بازگشت")) { activity.finish() }, dp(48), dp(48))
    header.addView(title, LinearLayout.LayoutParams(0, WRAP_CONTENT, 1f))
    header.addView(startOver, LinearLayout.LayoutParams(0, dp(48), 1f).apply {
      setMargins(dp(8), 0, dp(8), 0)
    })
    header.addView(button(Glyph.LOCK, tr("Lock controls", "قفل کنترل‌ها")) { lock(true) }, dp(48), dp(48))
    header.addView(button(Glyph.MORE, tr("More options", "گزینه‌های بیشتر")) { menus.more() }, dp(48), dp(48))
    overlay.addView(header, slot(MATCH_PARENT, WRAP_CONTENT, Gravity.TOP))

    for (button in listOf(back, forward)) button.background = activity.touchSurface(Color.BLACK.opacity(145))
    transport.addView(back, dp(56), dp(56))
    transport.addView(play, LinearLayout.LayoutParams(dp(88), dp(88)).apply {
      setMargins(dp(22), 0, dp(22), 0)
    })
    transport.addView(forward, dp(56), dp(56))
    overlay.addView(transport, slot(WRAP_CONTENT, WRAP_CONTENT, Gravity.CENTER))
    buildPanel()
    overlay.addView(panel, slot(MATCH_PARENT, WRAP_CONTENT, Gravity.BOTTOM))
    unlock.background = activity.touchSurface(Color.BLACK.opacity(156))
    unlock.isVisible = false
    overlay.addView(unlock, slot(dp(52), dp(52), Gravity.TOP or Gravity.END).apply {
      topMargin = dp(8)
      marginEnd = dp(12)
    })
    hud.addView(preview.image, dp(160), dp(90))
    hud.addView(row().apply { addView(indicator, dp(42), dp(42)); addView(value) })
    hud.addView(gauge, dp(98), dp(8))
    root.addView(hud, slot(WRAP_CONTENT, WRAP_CONTENT, Gravity.CENTER))
    panel.addOnLayoutChangeListener { _, _, _, _, _, _, _, _, _ -> positionCaptions() }
    header.addOnLayoutChangeListener { _, _, _, _, _, _, _, _, _ -> positionCaptions() }
    root.addOnLayoutChangeListener { _, _, _, _, _, _, _, _, _ -> adapt() }
    sheets.onVisibility = { open ->
      if (open) {
        cancelInteractions()
        stopHiding()
      } else {
        activity.applyBars()
        postpone()
      }
    }
    tracks.applyStyle()
    applyAccent(sheets.accent)
    if (!live.resumeNotice) offerGuide()
  }

  private fun buildPanel() {
    panel.background = GradientDrawable(GradientDrawable.Orientation.BOTTOM_TOP,
      intArrayOf(Color.BLACK.opacity(218), Color.BLACK.opacity(120), Color.TRANSPARENT))
    panel.setPadding(dp(16), dp(12), dp(16), dp(10))
    val timeline = row().apply {
      layoutDirection = View.LAYOUT_DIRECTION_LTR
      addView(elapsed)
      addView(seek, LinearLayout.LayoutParams(0, dp(48), 1f))
      addView(remaining)
    }
    for (label in listOf(elapsed, remaining)) {
      label.fontFeatureSettings = "tnum"
      label.textDirection = View.TEXT_DIRECTION_LTR
      label.maxLines = 1
    }
    seek.setOnSeekBarChangeListener(object : SeekBar.OnSeekBarChangeListener {
      override fun onStartTrackingTouch(bar: SeekBar) {
        dragging = true
        stopHiding()
      }
      override fun onProgressChanged(bar: SeekBar, progress: Int, user: Boolean) {
        if (!user || player.duration <= 0 || !player.isCurrentMediaItemSeekable) return
        val target = progress * player.duration / bar.max
        if (dragging) {
          elapsed.text = clock(target)
          remaining.text = "−" + clock(player.duration - target)
          previewAt(target)
          val delta = target - player.currentPosition
          feedback(if (delta < 0) Glyph.REWIND else Glyph.FORWARD,
            clock(target) + (if (delta < 0) "  −" else "  +") + clock(kotlin.math.abs(delta)), null)
        } else player.seekTo(target)
      }
      override fun onStopTrackingTouch(bar: SeekBar) {
        if (dragging && player.duration > 0 && player.isCurrentMediaItemSeekable) {
          player.seekTo(bar.progress * player.duration / bar.max)
        }
        dragging = false
        time()
        finishGesture()
      }
    })
    panel.addView(timeline, MATCH_PARENT, WRAP_CONTENT)
    panel.addView(tools.apply {
      addView(speed, dp(64), dp(48))
      addView(View(activity), LinearLayout.LayoutParams(0, 1, 1f))
      for (tool in listOf(listen, subs, this@VideoControls.size, pipButton, stop)) addView(tool, dp(48), dp(48))
    }, MATCH_PARENT, WRAP_CONTENT)
    ending.isVisible = false
    ending.addView(activity.label(15, true).apply {
      gravity = Gravity.CENTER
      text = tr("Replay", "پخش مجدد")
      isFocusable = true
      background = activity.touchSurface(Color.WHITE.opacity(32))
      setPadding(dp(16), 0, dp(16), 0)
      setOnClickListener { play.performClick() }
    }, WRAP_CONTENT, dp(48))
    ending.addView(next, LinearLayout.LayoutParams(0, dp(48), 1f).apply { marginStart = dp(12) })
    panel.addView(ending, MATCH_PARENT, WRAP_CONTENT)
  }

  private fun dismissResume() {
    live.resumeNotice = false
    startOver.isVisible = false
    title.isVisible = true
  }

  private fun offerGuide() {
    val prefs = activity.videoSettings()
    if (prefs.getBoolean("orbitGuide", false) || live.listening) return
    val guide = row().apply {
      background = activity.pill(Color.BLACK.opacity(185))
      addView(activity.label(14, true).apply {
        text = tr("Explore gestures", "آشنایی با حرکت‌ها")
        setPaddingRelative(dp(18), 0, dp(8), 0)
        background = activity.touchSurface()
        isFocusable = true
        setOnClickListener { menus.guide(); this@VideoControls.overlay.removeView(parent as View) }
      }, WRAP_CONTENT, dp(48))
      addView(button(Glyph.CLOSE, tr("Dismiss", "بستن")) { this@VideoControls.overlay.removeView(this) }, dp(48), dp(48))
    }
    guideTip = guide
    overlay.addView(guide, slot(WRAP_CONTENT, WRAP_CONTENT, Gravity.TOP or Gravity.CENTER_HORIZONTAL).apply {
      topMargin = dp(68)
    })
    guide.doOnLayout {
      if (overlay.height >= dp(408)) {
        prefs.edit().putBoolean("orbitGuide", true).apply()
        guide.postDelayed({ overlay.removeView(guide) }, 5000)
      } else overlay.removeView(guide)
    }
  }

  private fun adapt() {
    val height = root.height - overlay.paddingTop - overlay.paddingBottom
    val width = root.width - overlay.paddingLeft - overlay.paddingRight
    val compact = height < dp(350)
    val edge = if (compact) 4 else 12
    panel.updatePadding(top = dp(edge), bottom = dp(if (compact) 2 else 10))
    header.updatePadding(bottom = dp(if (compact) 4 else 20))
    val diameter = dp(if (height < dp(276) || width < dp(280)) 56 else if (compact) 72 else 88)
    if (play.layoutParams.width != diameter) play.updateLayoutParams { this.width = diameter; this.height = diameter }
    val ended = player.playbackState == Player.STATE_ENDED && !live.listening
    tools.isVisible = !ended && (height >= dp(265) || live.listening)
    ending.isVisible = ended
    transport.translationY = if (height < dp(440) && (tools.isVisible || ended)) -dp(18).toFloat() else 0f
    listen.isVisible = live.listening || width >= dp(304)
    size.isVisible = !live.listening && width >= dp(248)
    remaining.isVisible = width >= dp(300) && activity.resources.configuration.fontScale < 1.5f
    value.textSize = if (width < dp(360)) 16f else 20f
    val previewHeight = dp(if (compact) 62 else 90)
    if (preview.image.layoutParams.height != previewHeight) preview.image.updateLayoutParams { this.height = previewHeight }
  }

  fun applyAccent(accent: Int) {
    sheets.accent = accent
    play.tint = accent
    indicator.tint = accent
    speed.setTextColor(accent)
    speed.background = activity.touchSurface(accent.opacity(38))
    for (action in listOf(startOver, next)) {
      action.background = activity.touchSurface(accent)
      action.setTextColor(Color.BLACK)
    }
    val colors = ColorStateList.valueOf(accent)
    seek.progressTintList = colors
    seek.thumbTintList = colors
    seek.progressBackgroundTintList = ColorStateList.valueOf(Color.WHITE.opacity(78))
    gauge.progressTintList = colors
    spinner.indeterminateTintList = colors
    listeningArt.accent = accent
    listeningArt.background = GradientDrawable(GradientDrawable.Orientation.TOP_BOTTOM,
      intArrayOf(accent.opacity(96), accent.opacity(22), Color.BLACK)).apply {
      gradientType = GradientDrawable.RADIAL_GRADIENT
      gradientRadius = dp(300).toFloat()
    }
  }

  private fun previewAt(target: Long) {
    if (!live.listening && root.height >= dp(290)) preview.show(target)
  }

  private fun feedback(icon: Glyph, text: String, level: Float?) {
    if (icon != Glyph.REWIND && icon != Glyph.FORWARD) preview.clear()
    root.removeCallbacks(dismissHud)
    indicator.glyph = icon
    if (value.text != text) value.text = text
    gauge.isVisible = level != null
    if (level != null) gauge.progress = (level * 100).toInt()
    val gravity = when (icon) {
      Glyph.SOUND, Glyph.MUTE -> Gravity.CENTER_VERTICAL or Gravity.LEFT
      Glyph.SUN -> Gravity.CENTER_VERTICAL or Gravity.RIGHT
      else -> Gravity.CENTER
    }
    val layout = hud.layoutParams as FrameLayout.LayoutParams
    if (layout.gravity != gravity) {
      layout.gravity = gravity
      layout.leftMargin = if (gravity == Gravity.CENTER) 0 else overlay.paddingLeft + dp(18)
      layout.rightMargin = if (gravity == Gravity.CENTER) 0 else overlay.paddingRight + dp(18)
      hud.layoutParams = layout
    }
    if (!hud.isVisible || hud.alpha < 1f) {
      hud.animate().cancel()
      hud.alpha = 1f
      hud.isVisible = true
      transport.animate().cancel()
      transport.isInvisible = true
      transport.alpha = 0f
    }
  }

  private fun finishGesture() {
    if (hud.isVisible) {
      root.removeCallbacks(dismissHud)
      root.postDelayed(dismissHud, 650)
    }
    postpone()
  }

  private fun cancelInteractions() {
    touchingControls = false
    gestures.cancel()
    preview.clear()
    dragging = false
    root.removeCallbacks(dismissHud)
    hud.animate().cancel()
    hud.isVisible = false
    transport.isVisible = shown && !locked
    transport.alpha = if (shown) 1f else 0f
  }

  private fun switchMode() {
    cancelInteractions()
    if (!live.listening) picture.player = null
    live.switchMode()
  }

  private fun lock(value: Boolean) {
    cancelInteractions()
    locked = value
    interaction.isVisible = !locked && !live.listening && !pip
    unlock.isVisible = value
    root.performHapticFeedback(HapticFeedbackConstants.VIRTUAL_KEY)
    show(!value)
    if (value) unlock.requestFocus()
  }

  private fun positionCaptions() {
    captions.updatePadding(
      left = overlay.paddingLeft, right = overlay.paddingRight,
      top = overlay.paddingTop + if (shown && !pip) header.height else 0,
      bottom = overlay.paddingBottom + if (shown && !pip) panel.height else 0)
  }

  private fun fade(view: View, visible: Boolean) {
    view.animate().cancel()
    if (visible) view.isVisible = true
    view.animate().alpha(if (visible) 1f else 0f).setDuration(if (visible) 160 else 190)
      .withEndAction { if (!visible) view.isVisible = false }.start()
  }

  private fun show(value: Boolean) {
    shown = !locked && (value || live.listening || !player.isPlaying || accessibility.isTouchExplorationEnabled)
    if (!shown) dismissResume()
    overlay.importantForAccessibility = if (shown || locked) View.IMPORTANT_FOR_ACCESSIBILITY_AUTO
      else View.IMPORTANT_FOR_ACCESSIBILITY_NO_HIDE_DESCENDANTS
    if (!shown) guideTip?.let { overlay.removeView(it); guideTip = null }
    fade(header, shown)
    fade(panel, shown)
    if (!hud.isVisible || !shown) fade(transport, shown)
    positionCaptions()
    if (shown) time()
    postpone()
  }

  private fun stopHiding() {
    root.removeCallbacks(hide)
    hideScheduled = false
  }

  private fun mayHide() = shown && !pip && foreground && !locked && !live.listening && !dragging &&
    !accessibility.isTouchExplorationEnabled && !gestures.active && !touchingControls &&
    player.isPlaying && !sheets.showing && !disposed

  private fun postpone() {
    stopHiding()
    if (mayHide()) hideScheduled = root.postDelayed(hide, 3000)
  }

  fun time() {
    if (dragging || disposed || pip || !shown || !foreground) return
    val duration = player.duration
    val now = player.currentPosition
    seek.isEnabled = duration > 0 && player.isCurrentMediaItemSeekable
    elapsed.text = clock(now)
    remaining.text = if (duration > 0) "−" + clock(duration - now) else "–:–"
    val fraction = if (duration > 0) (now.toFloat() / duration).coerceIn(0f, 1f) else 0f
    play.progress = fraction
    seek.progress = (fraction * seek.max).toInt()
  }

  fun visibility(visible: Boolean, inPip: Boolean) {
    foreground = visible
    pip = inPip
    if (!visible || inPip) cancelInteractions()
    overlay.isVisible = !pip
    levels.visible(visible && !pip && !live.listening)
    if (!visible || inPip) stopHiding()
    if (visible && !inPip && !locked) show(true)
    refresh()
  }

  fun refresh() {
    if (disposed || live !== VideoSession.active) return
    val audio = live.listening
    if (wasListening != audio) {
      wasListening = audio
      adapt()
      levels.visible(foreground && !pip && !audio)
      show(true)
    }
    picture.player = if (audio) null else player
    picture.isVisible = !audio
    interaction.isVisible = !audio && !locked && !pip
    zoom.update(player.videoSize, pip)
    captions.isVisible = !audio
    captions.setCues(player.currentCues.cues)
    root.keepScreenOn = !audio && player.isPlaying
    listeningArt.isVisible = audio
    title.text = if (audio) tr("Listen only  ·  ", "فقط صدا  ·  ") + live.file.title else live.file.title
    listen.isEnabled = live.hasAudio || audio
    listen.alpha = if (listen.isEnabled) 1f else .4f
    listen.glyph = if (audio) Glyph.DISPLAY else Glyph.HEADPHONES
    listen.contentDescription = if (audio) tr("Watch video", "نمایش ویدیو") else tr("Listen only", "فقط صدا")
    subs.isVisible = !audio
    subs.tint = if (player.currentTracks.isTypeSelected(C.TRACK_TYPE_TEXT)) sheets.accent else Color.WHITE
    stop.isVisible = audio
    if (audio) guideTip?.let { overlay.removeView(it); guideTip = null }
    pipButton.isVisible = !audio && activity.supportsPip
    val ended = player.playbackState == Player.STATE_ENDED
    if (ended || audio) dismissResume()
    startOver.isVisible = live.resumeNotice && player.isCurrentMediaItemSeekable
    title.isVisible = !startOver.isVisible
    if (ended) {
      val choice = live.following.firstOrNull()
      next.isVisible = choice != null
      next.text = tr("Play next", "پخش بعدی") + "  ·  " + choice?.title.orEmpty()
    }
    if (ending.isVisible != (ended && !audio)) adapt()
    val buffering = player.playbackState == Player.STATE_BUFFERING && player.playWhenReady
    spinner.isVisible = buffering && !pip
    play.glyph = when {
      ended -> Glyph.REPLAY
      player.playWhenReady -> Glyph.PAUSE
      else -> Glyph.PLAY
    }
    play.contentDescription = when {
      ended -> tr("Replay", "پخش مجدد")
      player.playWhenReady -> tr("Pause", "مکث")
      else -> tr("Play", "پخش")
    }
    speed.text = speedLabel(player.playbackParameters.speed)
    speed.contentDescription = tr("Playback speed ", "سرعت پخش ") + speed.text
    back.seconds = live.backSeconds.toString()
    forward.seconds = live.forwardSeconds.toString()
    back.contentDescription = tr("Back ${live.backSeconds} seconds", "${live.backSeconds} ثانیه عقب")
    forward.contentDescription = tr("Forward ${live.forwardSeconds} seconds", "${live.forwardSeconds} ثانیه جلو")
    for (skip in listOf(back, forward)) {
      skip.isEnabled = player.isCurrentMediaItemSeekable
      skip.alpha = if (skip.isEnabled) 1f else .45f
    }
    if (!locked && !shown && (!player.playWhenReady || ended || audio)) show(true)
    if (!mayHide()) stopHiding() else if (!hideScheduled) postpone()
    time()
  }

  fun dispose() {
    disposed = true
    live.framing = zoom.framing
    live.magnification = zoom.factor
    preview.dispose()
    accessibility.removeTouchExplorationStateChangeListener(explorationChanged)
    cancelInteractions()
    levels.visible(false)
    sheets.onVisibility = {}
    sheets.dismiss()
    stopHiding()
    callback.remove()
    picture.player = null
  }
}
