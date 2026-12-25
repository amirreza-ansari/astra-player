package com.astra.offlineplayer.video

import android.content.ContentUris
import android.content.Context
import android.content.Intent
import android.graphics.Bitmap
import android.net.Uri
import android.os.Build
import android.provider.MediaStore
import android.util.Size
import com.astra.offlineplayer.library.NativeVideosSpec
import com.facebook.react.bridge.*
import java.io.File
import java.util.concurrent.Executors
import java.util.UUID

internal data class VideoChoice(val uri: Uri, val title: String)

internal object VideoOrder {
  private var pending: Pair<String, List<VideoChoice>>? = null

  fun attach(intent: Intent, following: List<VideoChoice>) {
    val key = UUID.randomUUID().toString()
    pending = key to following
    intent.putExtra("astra.order", key)
  }

  fun take(intent: Intent): List<VideoChoice> {
    val order = pending ?: return emptyList()
    if (order.first != intent.getStringExtra("astra.order")) return emptyList()
    pending = null
    return order.second
  }
}

internal fun Context.videoThumbnail(source: Uri): Bitmap? {
  if (source.authority != MediaStore.AUTHORITY || source.pathSegments.getOrNull(1) != "video") return null
  if (Build.VERSION.SDK_INT >= 29) return contentResolver.loadThumbnail(source, Size(300, 180), null)
  @Suppress("DEPRECATION")
  return MediaStore.Video.Thumbnails.getThumbnail(contentResolver, ContentUris.parseId(source),
    MediaStore.Video.Thumbnails.MINI_KIND, null)
}

class Videos(private val context: ReactApplicationContext) : NativeVideosSpec(context) {
  private val worker = Executors.newSingleThreadExecutor()
  private val images = Executors.newSingleThreadExecutor()
  override fun language(): String = context.resources.configuration.locales[0].language

  private val notifyChange: (String) -> Unit = { mode ->
    if (context.hasActiveReactInstance()) emitOnVideoChanged(mode)
  }

  override fun initialize() {
    super.initialize()
    VideoSession.observer = notifyChange
  }

  override fun removeHistory(uri: String, promise: Promise) {
    context.runOnUiQueueThread {
      if (VideoSession.active?.file?.uri?.toString() == uri) {
        promise.reject("ACTIVE_VIDEO", "Stop playback before removing history")
      } else {
        context.videoHistory().edit().remove(uri).apply()
        promise.resolve(null)
      }
    }
  }

  override fun open(uri: String?, following: ReadableArray, promise: Promise) {
    val order = (0 until minOf(following.size(), 100)).mapNotNull { index ->
      val item = following.getMap(index) ?: return@mapNotNull null
      val source = item.getString("uri")?.let(Uri::parse) ?: return@mapNotNull null
      if (source.scheme == "content") VideoChoice(source, item.getString("title").orEmpty()) else null
    }
    context.runOnUiQueueThread {
      runCatching {
        val host = checkNotNull(context.currentActivity)
        val intent = Intent(host, VideoActivity::class.java)
        if (uri != null) {
          intent.data = Uri.parse(uri)
          VideoOrder.attach(intent, order)
        }
        host.startActivity(intent)
      }.fold({ promise.resolve(null) }, { promise.reject("VIDEO_OPEN", it) })
    }
  }

  override fun scan(promise: Promise) {
    context.runOnUiQueueThread {
      val live = VideoSession.active
      val active = live?.file
      val listening = live?.listening == true
      val position = live?.player?.currentPosition
      val length = live?.player?.duration ?: 0
      worker.execute {
        runCatching {
          val history = context.videoHistory().all.keys.mapNotNull { context.history(it) }.associateBy { it.uri }
          val result = Arguments.createArray()
          val seen = mutableSetOf<String>()
          fun add(uri: String, title: String, duration: Long, folder: String, added: Long = 0, version: String = "") {
            if (!seen.add(uri)) return
            val saved = history[uri]
            val current = active?.uri?.toString() == uri
            result.pushMap(Arguments.createMap().apply {
              putString("uri", uri)
              putString("title", title)
              putString("folder", folder)
              putDouble("duration", (if (current && length > 0) length else duration).toDouble())
              putDouble("position", (if (current) position else saved?.position)?.toDouble() ?: 0.0)
              putDouble("updated", saved?.updated?.toDouble() ?: 0.0)
              putBoolean("completed", saved?.completed == true)
              putBoolean("active", current)
              putBoolean("listening", current && listening)
              putDouble("added", added.toDouble() * 1000)
              putString("version", version)
            })
          }
          val collection = MediaStore.Video.Media.EXTERNAL_CONTENT_URI
          val columns = arrayOf("_id", "_display_name", "duration",
            if (Build.VERSION.SDK_INT >= 29) "relative_path" else "bucket_display_name",
            "date_added", "date_modified", "_size")
          try {
            context.contentResolver.query(collection, columns, null, null, "date_added DESC")?.use { cursor ->
              while (cursor.moveToNext()) {
                val uri = ContentUris.withAppendedId(collection, cursor.getLong(0))
                add(uri.toString(), cursor.getString(1) ?: uri.lastPathSegment.orEmpty(), cursor.getLong(2),
                  cursor.getString(3).orEmpty().trimEnd('/'), cursor.getLong(4),
                  "${cursor.getLong(5)}-${cursor.getLong(6)}")
              }
            }
          } catch (_: SecurityException) {
            Unit
          }
          history.values.forEach { add(it.uri, it.title, it.duration, "") }
          active?.let { add(it.uri.toString(), it.title, 0, "") }
          result
        }.fold(promise::resolve) { promise.reject("VIDEO_SCAN", it) }
      }
    }
  }

  private var sinceTrim = 32

  override fun thumbnail(uri: String, version: String, promise: Promise) {
    images.execute {
      promise.resolve(runCatching {
        val source = Uri.parse(uri)
        if (source.authority != MediaStore.AUTHORITY || source.pathSegments.getOrNull(1) != "video") return@runCatching null
        if (!version.matches(Regex("[0-9]+-[0-9]+"))) return@runCatching null
        val folder = File(context.cacheDir, "video-covers").apply { mkdirs() }
        val output = File(folder, "${ContentUris.parseId(source)}-$version.jpg")
        if (output.length() == 0L) {
          val bitmap = context.videoThumbnail(source) ?: return@runCatching null
          try {
            output.outputStream().use { check(bitmap.compress(Bitmap.CompressFormat.JPEG, 82, it)) }
          } catch (error: Exception) {
            output.delete()
            throw error
          } finally { bitmap.recycle() }
          if (++sinceTrim >= 32) {
            sinceTrim = 0
            var size = 0L
            folder.listFiles()?.sortedByDescending { it.lastModified() }?.forEach {
              size += it.length()
              if (size > 32L * 1024 * 1024 && it != output) it.delete()
            }
          }
        } else output.setLastModified(System.currentTimeMillis())
        Uri.fromFile(output).toString()
      }.getOrNull())
    }
  }

  override fun invalidate() {
    if (VideoSession.observer === notifyChange) VideoSession.observer = null
    worker.shutdownNow()
    images.shutdownNow()
    super.invalidate()
  }
}
