@file:androidx.annotation.OptIn(androidx.media3.common.util.UnstableApi::class)

package com.astra.offlineplayer.video

import android.app.PictureInPictureParams
import android.content.*
import android.content.pm.PackageManager
import android.content.res.Configuration
import android.media.AudioManager
import android.net.Uri
import android.os.Build
import android.os.Bundle
import android.os.IBinder
import android.util.Rational
import android.widget.Toast
import androidx.activity.ComponentActivity
import androidx.activity.result.contract.ActivityResultContracts
import androidx.core.view.WindowCompat
import androidx.core.view.WindowInsetsCompat
import androidx.core.view.WindowInsetsControllerCompat
import androidx.media3.common.C
import androidx.media3.common.Player
import androidx.media3.common.PlaybackException
import com.astra.offlineplayer.library.artworkColors
import com.doublesymmetry.trackplayer.service.MusicService
import java.io.FileNotFoundException
import kotlinx.coroutines.*

class VideoActivity : ComponentActivity(), ServiceConnection {
  private val scope = MainScope()
  private lateinit var host: MusicService
  private var bound = false
  private var resumed = false
  private var restored = false
  private var opening: Job? = null
  private var captionJob: Job? = null
  private var pendingPlay = false
  private var hasPaused = false
  private var session: VideoSession? = null
  private var controls: VideoControls? = null
  private var failure: Throwable? = null
  private var unsupported = false
  private var picking = false
  private var miniPlayer = false
  private var pendingPip = false
  internal val sheets by lazy { OrbitSheets(this) }
  internal val supportsPip by lazy {
    Build.VERSION.SDK_INT >= 26 && packageManager.hasSystemFeature(PackageManager.FEATURE_PICTURE_IN_PICTURE)
  }
  internal var immersive = true
    set(value) { field = value; applyBars() }

  internal fun applyBars() {
    if (miniPlayer || isFinishing || isDestroyed) return
    val bars = WindowCompat.getInsetsController(window, window.decorView)
    bars.systemBarsBehavior = WindowInsetsControllerCompat.BEHAVIOR_SHOW_TRANSIENT_BARS_BY_SWIPE
    if (immersive) bars.hide(WindowInsetsCompat.Type.systemBars()) else bars.show(WindowInsetsCompat.Type.systemBars())
  }

  internal fun enterMiniPlayer() {
    val live = session ?: return
    if (Build.VERSION.SDK_INT < 26 || !supportsPip || !resumed || live.listening || pendingPip) return
    val size = live.player.videoSize
    val ratio = if (size.height == 0) 16f / 9f else size.width * size.pixelWidthHeightRatio / size.height
    val params = PictureInPictureParams.Builder()
      .setAspectRatio(Rational((ratio.coerceIn(.42f, 2.38f) * 1000).toInt(), 1000)).build()
    pendingPip = true
    controls?.visibility(false, true)
    if (!runCatching { enterPictureInPictureMode(params) }.getOrDefault(false)) {
      pendingPip = false
      controls?.visibility(resumed, false)
      Toast.makeText(this, words("Picture in picture unavailable", "تصویر در تصویر در دسترس نیست"), Toast.LENGTH_SHORT).show()
    }
  }

  override fun onPictureInPictureModeChanged(inPip: Boolean, config: Configuration) {
    super.onPictureInPictureModeChanged(inPip, config)
    pendingPip = false
    miniPlayer = inPip
    session?.visible = resumed || inPip
    controls?.visibility(resumed, inPip)
    if (!inPip && resumed) applyBars()
  }

  private val picker = registerForActivityResult(ActivityResultContracts.StartActivityForResult()) { result ->
    picking = false
    val data = result.data
    if (result.resultCode == RESULT_OK && data?.data != null) {
      intent = data
      restored = false
      hasPaused = false
      if (::host.isInitialized) open(data)
    } else if (session == null) finish()
    else session?.player?.playerError?.let { errorDialog(problem(it)) }
  }

  private val subtitles = registerForActivityResult(ActivityResultContracts.StartActivityForResult()) { result ->
    val uri = result.data?.data
    if (result.resultCode == RESULT_OK && uri != null) subtitle(uri)
  }

  internal fun subtitle(uri: Uri) {
    session?.let { live ->
      captionJob?.cancel()
      captionJob = scope.launch {
        runCatching { live.addSubtitle(uri) }.onFailure {
          ensureActive()
          if (session !== live) return@launch
          Toast.makeText(this@VideoActivity, words("Choose a readable UTF-8 SRT or VTT file.",
            "یک فایل خوانای SRT یا VTT با کدگذاری UTF-8 انتخاب کنید."), Toast.LENGTH_LONG).show()
        }
      }
    }
  }

  override fun onCreate(state: Bundle?) {
    super.onCreate(state)
    volumeControlStream = AudioManager.STREAM_MUSIC
    WindowCompat.setDecorFitsSystemWindows(window, false)
    applyBars()
    restored = state != null || intent.action == Intent.ACTION_MAIN
    picking = state?.getBoolean("picking") == true
    bound = bindService(Intent(this, MusicService::class.java), this, BIND_AUTO_CREATE)
    if (!bound) errorDialog(words("Player unavailable. Try again.", "پخش‌کننده در دسترس نیست. دوباره تلاش کنید."))
  }

  override fun onSaveInstanceState(state: Bundle) {
    state.putBoolean("picking", picking)
    super.onSaveInstanceState(state)
  }

  override fun onServiceConnected(name: ComponentName, binder: IBinder) {
    host = (binder as MusicService.MusicBinder).service
    if (!picking && opening == null) open(intent)
  }

  override fun onServiceDisconnected(name: ComponentName) = finish()

  override fun onNewIntent(next: Intent) {
    super.onNewIntent(next)
    hasPaused = false
    intent = next
    restored = false
    if (::host.isInitialized) open(next)
  }

  private fun pick() {
    if (picking) return
    picking = true
    try {
      picker.launch(documentIntent(false))
    } catch (_: ActivityNotFoundException) {
      picking = false
      pickerUnavailable()
      if (session == null) finish()
    }
  }

  private fun pickSubtitle() {
    try {
      subtitles.launch(documentIntent(true))
    } catch (_: ActivityNotFoundException) {
      pickerUnavailable()
    }
  }

  private fun pickerUnavailable() {
    Toast.makeText(this, words("No local file picker available.", "انتخابگر فایل در دسترس نیست."),
      Toast.LENGTH_LONG).show()
  }

  internal fun playNext() {
    val order = session?.following ?: return
    val next = order.firstOrNull() ?: return
    val request = Intent(this, VideoActivity::class.java).setData(next.uri)
    VideoOrder.attach(request, order.drop(1))
    restored = false
    intent = request
    open(request)
  }

  private fun open(request: Intent) {
    opening?.cancel()
    opening = null
    pendingPlay = false
    sheets.dismiss()
    val uri = request.data ?: return pick()
    val following = VideoOrder.take(request)
    val live = VideoSession.active
    if (live != null && live.file.uri == uri && live.player.playerError == null &&
        (live.file.durable || request.flags and Intent.FLAG_GRANT_PERSISTABLE_URI_PERMISSION == 0)) {
      if (request.hasExtra("astra.order") && !restored) live.following = following
      if (session !== live) attach(live) else controls?.refresh()
      return
    }
    opening = scope.launch {
      val (file, history) = try {
        withContext(Dispatchers.IO) { host.localVideo(uri, request.flags) to history(uri.toString()) }
      } catch (error: Exception) {
        ensureActive()
        errorDialog(problem(error))
        return@launch
      }
      if (isFinishing || isDestroyed) return@launch
      val position = history?.takeIf { !it.completed && it.position > 0 &&
        (it.duration <= 0 || it.position < it.duration) }?.position ?: 0L
      val autoplay = !restored && request.action != RECONNECT && !hasPaused
      detach()
      val next = VideoSession(host, file, following)
      next.visible = resumed
      next.resumeNotice = position > 0 && autoplay
      pendingPlay = autoplay && !resumed
      next.start(position, autoplay)
      attach(next)
    }
  }

  private fun attach(live: VideoSession) {
    live.owner?.takeIf { it !== this }?.let { previous ->
      live.owner = this
      previous.detach()
      previous.finish()
    }
    live.owner = this
    session = live
    unsupported = false
    live.visible = resumed || miniPlayer
    sheets.accent = generatedAccent(live.file.title)
    val view = VideoControls(this, live, ::pickSubtitle, ::pick)
    controls = view
    setContentView(view.root)
    view.visibility(resumed, miniPlayer)
    scope.launch {
      val accent = withContext(Dispatchers.IO) {
        runCatching {
          val bitmap = videoThumbnail(live.file.uri) ?: return@runCatching null
          try { artworkColors(bitmap)?.accent } finally { bitmap.recycle() }
        }.getOrNull()
      }
      if (accent != null && controls === view) view.applyAccent(accent)
    }
    live.changed = {
      if (VideoSession.active !== live) finish()
      else {
        view.refresh()
        val error = live.player.playerError
        if (error != null && error !== failure) {
          failure = error
          errorDialog(problem(error))
        } else if (!unsupported && error == null && !live.listening &&
          live.player.playbackState == Player.STATE_READY &&
          !live.player.currentTracks.isTypeSupported(C.TRACK_TYPE_VIDEO)) {
          unsupported = true
          live.player.pause()
          errorDialog(words("No playable video track. Choose another video or a supported encoding.",
            "مسیر ویدیویی قابل پخش نیست. ویدیوی دیگری با کدک پشتیبانی‌شده انتخاب کنید."))
        }
      }
    }
    live.tick = view::time
    live.schedule()
    live.changed?.invoke()
  }

  private fun problem(error: Throwable): String {
    val code = (error as? PlaybackException)?.errorCode
    return when {
      error is SecurityException || code == PlaybackException.ERROR_CODE_IO_NO_PERMISSION ||
        generateSequence(error) { it.cause }.any { it is SecurityException } ->
        words("Access expired. Select the video again.", "دسترسی منقضی شد. ویدیو را دوباره انتخاب کنید.")
      error is FileNotFoundException || code == PlaybackException.ERROR_CODE_IO_FILE_NOT_FOUND ->
        words("File missing or moved. Locate the video again.", "فایل پیدا نشد یا جابه‌جا شده است. دوباره انتخاب کنید.")
      code != null && code in 3000..4999 ->
        words("Unsupported codec or damaged video. Try another file.", "کدک پشتیبانی نمی‌شود یا ویدیو خراب است. فایل دیگری انتخاب کنید.")
      else -> words("Cannot read this video offline. Choose a local file.", "خواندن آفلاین ویدیو ممکن نیست. فایل محلی انتخاب کنید.")
    }
  }

  private fun errorDialog(message: String) {
    sheets.show(words("Unable to play", "پخش ممکن نیست"), onCancel = { finish() }) {
      note(message)
      if (bound) action(words("Open file", "باز کردن فایل"), Glyph.PLAY) { pick() }
      action(words("Close player", "بستن پخش‌کننده"), Glyph.CLOSE) { finish() }
    }
  }

  override fun onResume() {
    super.onResume()
    resumed = true
    hasPaused = false
    pendingPip = false
    applyBars()
    session?.visible = true
    if (pendingPlay && session === VideoSession.active) session?.player?.play()
    pendingPlay = false
    controls?.visibility(true, miniPlayer)
  }

  override fun onPause() {
    resumed = false
    hasPaused = true
    pendingPlay = false
    val floating = miniPlayer || pendingPip || isInPictureInPictureMode
    controls?.visibility(false, floating)
    session?.takeIf { it === VideoSession.active }?.let {
      it.visible = floating
      if (!it.listening && !floating) it.player.pause()
      it.save()
    }
    super.onPause()
  }

  override fun onStop() {
    session?.takeIf { it === VideoSession.active }?.let {
      it.visible = false
      if (!it.listening) it.player.pause()
      it.save()
    }
    super.onStop()
  }

  private fun detach() {
    val live = session ?: return
    captionJob?.cancel()
    session = null
    controls?.dispose()
    controls = null
    if (live.owner !== this) return
    live.owner = null
    live.changed = null
    live.tick = null
    if (live === VideoSession.active) {
      if (!live.listening && !isChangingConfigurations) live.stop() else live.schedule()
    }
  }

  override fun onDestroy() {
    sheets.dismiss()
    detach()
    scope.cancel()
    if (bound) unbindService(this)
    super.onDestroy()
  }

  companion object {
    const val RECONNECT = "com.astra.offlineplayer.RECONNECT"
  }
}

internal fun clock(ms: Long): String {
  val total = ms.coerceAtLeast(0) / 1000
  val minutes = total / 60
  return (if (minutes >= 60) "${minutes / 60}:" else "") +
    (minutes % 60).toString().padStart(2, '0') + ":" + (total % 60).toString().padStart(2, '0')
}
