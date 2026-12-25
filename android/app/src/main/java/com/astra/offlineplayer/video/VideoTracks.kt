@file:androidx.annotation.OptIn(androidx.media3.common.util.UnstableApi::class)

package com.astra.offlineplayer.video

import android.net.Uri
import android.provider.OpenableColumns
import android.widget.*
import androidx.media3.common.*
import androidx.media3.ui.SubtitleView
import java.io.File
import java.nio.ByteBuffer
import kotlinx.coroutines.*

internal suspend fun VideoSession.addSubtitle(uri: Uri) {
  require(uri.scheme == "content")
  val (name, mime, bytes) = withContext(Dispatchers.IO) {
    val resolver = service.contentResolver
    val name = resolver.query(uri, arrayOf(OpenableColumns.DISPLAY_NAME), null, null, null)?.use {
      if (it.moveToFirst()) it.getString(0) else null
    } ?: uri.lastPathSegment.orEmpty()
    val bytes = checkNotNull(resolver.openInputStream(uri)).use { stream ->
      val output = java.io.ByteArrayOutputStream()
      val buffer = ByteArray(8192)
      while (true) {
        val count = stream.read(buffer)
        if (count < 0) break
        require(output.size() + count <= 4 * 1024 * 1024)
        output.write(buffer, 0, count)
      }
      output.toByteArray()
    }
    val content = Charsets.UTF_8.newDecoder().decode(ByteBuffer.wrap(bytes)).toString().removePrefix("\uFEFF")
    require("-->" in content)
    val mime = when {
      content.startsWith("WEBVTT") -> MimeTypes.TEXT_VTT
      Regex("""(?m)^\s*\d+\s*\r?\n\s*\d+:\d+.*-->""").containsMatchIn(content) -> MimeTypes.APPLICATION_SUBRIP
      else -> error("Invalid subtitles")
    }
    Triple(name, mime, bytes)
  }
  if (VideoSession.active !== this) return
  var temporary: File? = null
  val local = try {
    val created = withContext(Dispatchers.IO) {
      File.createTempFile("caption-", ".txt", service.cacheDir).also {
        temporary = it
        it.writeBytes(bytes)
      }
    }
    if (VideoSession.active !== this) return
    sidecars.add(created)
    temporary = null
    created
  } finally {
    temporary?.let { withContext(NonCancellable + Dispatchers.IO) { it.delete() } }
  }
  val subtitle = MediaItem.SubtitleConfiguration.Builder(Uri.fromFile(local))
    .setLabel(name).setId(local.name).setMimeType(mime).setSelectionFlags(C.SELECTION_FLAG_DEFAULT).build()
  val item = checkNotNull(player.currentMediaItem)
  val files = item.localConfiguration?.subtitleConfigurations.orEmpty().filterNot { it.label == name } + subtitle
  pendingCaption = subtitle
  player.trackSelectionParameters = player.trackSelectionParameters.buildUpon()
    .clearOverridesOfType(C.TRACK_TYPE_TEXT).setTrackTypeDisabled(C.TRACK_TYPE_TEXT, false).build()
  player.setMediaItem(item.buildUpon().setSubtitleConfigurations(files).build(), player.currentPosition)
  player.prepare()
}

internal fun VideoSession.select(group: Tracks.Group?, index: Int = 0) {
  val type = group?.type ?: C.TRACK_TYPE_TEXT
  if (type == C.TRACK_TYPE_TEXT) {
    pendingCaption = null
    if (group == null || bitmap(group.getTrackFormat(index))) delayMs = 0
  }
  player.trackSelectionParameters = player.trackSelectionParameters.buildUpon()
    .clearOverridesOfType(type).setTrackTypeDisabled(type, group == null).apply {
      if (group != null) setOverrideForType(TrackSelectionOverride(group.mediaTrackGroup, index))
    }.build()
}

private fun bitmap(format: Format) = listOf(format.sampleMimeType, format.codecs).any {
  it in setOf(MimeTypes.APPLICATION_PGS, MimeTypes.APPLICATION_VOBSUB, MimeTypes.APPLICATION_DVBSUBS)
}

internal class VideoTracks(private val activity: VideoActivity, private val live: VideoSession,
  private val captions: SubtitleView, private val add: () -> Unit) {
  private fun tr(english: String, persian: String) = activity.words(english, persian)
  private val style = CaptionSettings(activity, captions)
  fun applyStyle() = style.apply()
  private val player = live.player

  fun choose(type: Int) {
    val text = type == C.TRACK_TYPE_TEXT
    val options = mutableListOf<Pair<String, () -> Unit>>()
    val unsupported = mutableSetOf<Int>()
    var current = -1
    var selected: Format? = null
    if (text) options.add(tr("Off", "خاموش") to { live.select(null) })
    var number = 0
    for (group in player.currentTracks.groups.filter { it.type == type }) {
      for (index in 0 until group.length) {
        number++
        val format = group.getTrackFormat(index)
        val supported = group.isTrackSupported(index)
        val labels = mutableListOf<String>()
        labels.add(format.label?.takeIf { it.isNotBlank() } ?: tr("Track $number", "مسیر $number"))
        format.language?.let { labels.add(it) }
        if (format.channelCount > 0) labels.add(tr("${format.channelCount} channels", "${format.channelCount} کانال"))
        if (format.bitrate > 0) labels.add("${format.bitrate / 1000} kb/s")
        if (text) labels.add(when {
          bitmap(format) -> tr("Bitmap", "تصویری")
          listOf(format.codecs, format.sampleMimeType).any { it in setOf(MimeTypes.TEXT_SSA,
            MimeTypes.APPLICATION_TTML, MimeTypes.TEXT_VTT, MimeTypes.APPLICATION_MP4VTT) } -> tr("Styled text", "متن قالب‌دار")
          else -> tr("Text", "متن")
        }) else format.sampleMimeType?.substringAfter('/')?.let { labels.add(it) }
        if (format.selectionFlags and C.SELECTION_FLAG_FORCED != 0) labels.add(tr("Forced", "اجباری"))
        if (format.selectionFlags and C.SELECTION_FLAG_DEFAULT != 0) labels.add(tr("Default", "پیش‌فرض"))
        if (!supported) {
          unsupported.add(options.size)
          labels.add(tr("Unsupported", "پشتیبانی نمی‌شود"))
        }
        if (group.isTrackSelected(index)) {
          current = options.size
          selected = format
        }
        options.add(labels.joinToString(" · ") to { if (supported) live.select(group, index) })
      }
    }
    if (text) {
      if (selected == null) current = 0
      options.add(tr("Add subtitle file", "افزودن فایل زیرنویس") to add)
      live.file.nearby.forEach { uri ->
        val name = uri.lastPathSegment?.substringAfterLast('/')?.substringAfter(':').orEmpty()
        options.add(tr("Nearby: ", "کنار ویدیو: ") + name to { activity.subtitle(uri) })
      }
      if (selected != null && !bitmap(selected)) {
        options.add(tr("Appearance", "ظاهر زیرنویس") to { style.show() })
        if (player.isCurrentMediaItemSeekable) {
          options.add(tr("Delay: ${live.delayMs} ms", "تأخیر: ${live.delayMs} میلی‌ثانیه") to { timing() })
        }
      }
    }
    activity.sheets.show(if (text) tr("Subtitles", "زیرنویس") else tr("Audio tracks", "مسیرهای صوتی")) {
      if (options.isEmpty()) note(tr("No audio tracks", "مسیر صوتی وجود ندارد"))
      options.forEachIndexed { index, option ->
        action(option.first, selected = current == index, enabled = index !in unsupported, action = option.second)
      }
    }
  }

  private fun timing() {
    val value = activity.label(26, true).apply { gravity = android.view.Gravity.CENTER }
    fun adjust(offset: Long) {
      val next = offset.coerceIn(-10000, 10000)
      if (next != live.delayMs) {
        live.delayMs = next
        player.seekTo(player.currentPosition)
      }
      value.text = (if (next > 0) "+" else "") + "$next ms"
    }
    adjust(live.delayMs)
    activity.sheets.show(tr("Subtitle timing", "زمان‌بندی زیرنویس")) {
      note(tr("Positive delay shows captions later.", "تأخیر مثبت زیرنویس را دیرتر نشان می‌دهد."))
      body.addView(value, -1, activity.dp(60))
      val buttons = LinearLayout(activity).apply { layoutDirection = android.view.View.LAYOUT_DIRECTION_LTR }
      for (step in listOf(-500, -50, 50, 500)) buttons.addView(activity.label(15, true).apply {
        text = if (step > 0) "+$step" else step.toString()
        gravity = android.view.Gravity.CENTER
        setTextColor(activity.sheets.accent)
        background = activity.touchSurface()
        isFocusable = true
        setOnClickListener { adjust(live.delayMs + step) }
      }, LinearLayout.LayoutParams(0, activity.dp(52), 1f))
      body.addView(buttons)
      action(tr("Reset", "بازنشانی"), Glyph.REPLAY, close = false) { adjust(0) }
    }
  }
}
