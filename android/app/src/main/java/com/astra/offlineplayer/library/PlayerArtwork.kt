package com.astra.offlineplayer.library

import android.content.Context
import android.graphics.Bitmap
import android.graphics.BitmapFactory
import android.graphics.Color
import android.media.MediaMetadataRetriever
import android.net.Uri
import com.facebook.react.bridge.Arguments
import com.facebook.react.bridge.WritableMap
import java.io.File
import java.io.InputStream

internal class PlayerArtwork(private val context: Context) {
  private val tracks = Regex("content://media/external/audio/media/[0-9]+")
  private val albums = Regex("content://media/external/audio/albumart/[0-9]+")

  fun load(trackUri: String, albumUri: String?): WritableMap? {
    if (!tracks.matches(trackUri)) return null
    try {
      val reader = MediaMetadataRetriever()
      val bytes = try {
        reader.setDataSource(context, Uri.parse(trackUri))
        reader.embeddedPicture
      } finally {
        reader.release()
      }
      if (bytes != null && bytes.size <= 16 * 1024 * 1024) {
        val palette = sample { bytes.inputStream() }
        if (palette != null) {
          val directory = File(context.cacheDir, "now-playing").apply { mkdirs() }
          val cover = File.createTempFile("cover-", ".img", directory)
          cover.writeBytes(bytes)
          directory.listFiles()?.filter { it != cover }?.sortedByDescending { it.lastModified() }
            ?.drop(1)?.forEach { it.delete() }
          palette.putString("uri", Uri.fromFile(cover).toString())
          return palette
        }
      }
    } catch (_: Exception) {
    }
    if (albumUri == null || !albums.matches(albumUri)) return null
    return sample { context.contentResolver.openInputStream(Uri.parse(albumUri)) }
      ?.apply { putString("uri", albumUri) }
  }

  private fun sample(open: () -> InputStream?): WritableMap? {
    val options = BitmapFactory.Options().apply { inJustDecodeBounds = true }
    open()?.use { BitmapFactory.decodeStream(it, null, options) }
    val edge = maxOf(options.outWidth, options.outHeight)
    if (edge <= 0) return null
    options.inJustDecodeBounds = false
    options.inSampleSize = Integer.highestOneBit((edge / 64).coerceAtLeast(1))
    val bitmap = open()?.use { BitmapFactory.decodeStream(it, null, options) } ?: return null
    return try {
      palette(bitmap)
    } finally {
      bitmap.recycle()
    }
  }

  private class Swatch {
    var count = 0
    var red = 0
    var green = 0
    var blue = 0
    val color get() = Color.rgb(red / count, green / count, blue / count)

    fun scoreAgainst(other: Int): Long {
      val deltaRed = red / count - Color.red(other)
      val deltaGreen = green / count - Color.green(other)
      val deltaBlue = blue / count - Color.blue(other)
      return count.toLong() * (deltaRed * deltaRed + deltaGreen * deltaGreen + deltaBlue * deltaBlue)
    }
  }

  private fun palette(bitmap: Bitmap): WritableMap? {
    val pixels = IntArray(bitmap.width * bitmap.height)
    bitmap.getPixels(pixels, 0, bitmap.width, 0, 0, bitmap.width, bitmap.height)
    val bins = arrayOfNulls<Swatch>(512)
    for (pixel in pixels) {
      if (Color.alpha(pixel) < 128) continue
      val red = Color.red(pixel)
      val green = Color.green(pixel)
      val blue = Color.blue(pixel)
      val index = (red shr 5) * 64 + (green shr 5) * 8 + (blue shr 5)
      val swatch = bins[index] ?: Swatch().also { bins[index] = it }
      swatch.count++
      swatch.red += red
      swatch.green += green
      swatch.blue += blue
    }
    val colors = bins.filterNotNull()
    val primary = colors.maxByOrNull { it.count }?.color ?: return null
    val secondary = colors.maxBy { it.scoreAgainst(primary) }.color
    val accent = listOf(primary, secondary).map { color ->
      FloatArray(3).also { Color.colorToHSV(color, it) }
    }.maxBy { it[1] * it[2] }
    accent[1] = accent[1].coerceAtMost(0.48f)
    accent[2] = 1f
    return Arguments.createMap().apply {
      putString("primary", hex(primary))
      putString("secondary", hex(secondary))
      putString("accent", hex(Color.HSVToColor(accent)))
    }
  }

  private fun hex(color: Int) = "#%06X".format(color and 0xFFFFFF)
}
