package com.astra.offlineplayer.video

import android.content.Context
import android.graphics.Bitmap
import android.media.MediaMetadataRetriever
import android.net.Uri
import android.os.Build
import android.util.LruCache
import android.widget.ImageView
import androidx.core.view.isVisible
import kotlinx.coroutines.*
import kotlinx.coroutines.channels.Channel

internal class VideoPreview(context: Context, private val uri: Uri) {
  val image = ImageView(context).apply {
    scaleType = ImageView.ScaleType.FIT_CENTER
    isVisible = false
  }
  private val app = context.applicationContext
  private val requests = Channel<Long>(Channel.CONFLATED)
  private val scope = CoroutineScope(SupervisorJob() + Dispatchers.IO)
  private var target = -1L
  private var running = false

  fun show(position: Long) {
    if (Build.VERSION.SDK_INT < 27) return
    val bucket = position / 500
    if (bucket == target) return
    target = bucket
    requests.trySend(bucket)
    if (running) return
    running = true
    scope.launch {
      val cache = object : LruCache<Long, Bitmap>(3 * 1024 * 1024) {
        override fun sizeOf(key: Long, value: Bitmap) = value.allocationByteCount
      }
      var decoder: MediaMetadataRetriever? = null
      try {
        for (time in requests) {
          if (time < 0) {
            decoder?.release()
            decoder = null
            continue
          }
          val frame = cache.get(time) ?: run {
            val source = decoder ?: MediaMetadataRetriever().also {
              decoder = it
              it.setDataSource(app, uri)
            }
            source.getScaledFrameAtTime(time * 500_000, MediaMetadataRetriever.OPTION_CLOSEST_SYNC, 320, 180)
              ?.also { cache.put(time, it) }
          }
          withContext(Dispatchers.Main.immediate) {
            if (time == target) {
              image.setImageBitmap(frame)
              image.isVisible = frame != null
            }
          }
        }
      } catch (cancelled: CancellationException) {
        throw cancelled
      } catch (_: Exception) {
        withContext(Dispatchers.Main.immediate) { clear() }
      } finally {
        runCatching { decoder?.release() }
        cache.evictAll()
      }
    }
  }

  fun clear() {
    if (target == -1L) return
    target = -1L
    image.isVisible = false
    image.setImageDrawable(null)
    requests.trySend(-1L)
  }

  fun dispose() {
    clear()
    requests.close()
    scope.cancel()
  }
}
