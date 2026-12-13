package com.astra.offlineplayer.library

import android.Manifest
import android.app.WallpaperColors
import android.content.ContentUris
import android.content.pm.PackageManager
import android.database.Cursor
import android.graphics.BitmapFactory
import android.graphics.Color
import android.net.Uri
import android.os.Build
import android.provider.MediaStore
import android.provider.MediaStore.Audio.Media
import com.facebook.react.bridge.Arguments
import com.facebook.react.bridge.Promise
import com.facebook.react.bridge.ReactApplicationContext
import com.facebook.react.bridge.WritableArray
import java.util.concurrent.Executors

class MediaStoreScanner(context: ReactApplicationContext) : NativeMediaStoreSpec(context) {
  private val worker = Executors.newSingleThreadExecutor()
  private val albumArt = Uri.parse("content://media/external/audio/albumart")

  override fun getArtworkAccent(uri: String, promise: Promise) {
    worker.execute {
      try {
        promise.resolve(readAccent(Uri.parse(uri)))
      } catch (_: Exception) {
        promise.resolve(null)
      }
    }
  }

  private fun readAccent(uri: Uri): String? {
    if (Build.VERSION.SDK_INT < Build.VERSION_CODES.O_MR1 || !uri.toString().startsWith("$albumArt/")) {
      return null
    }
    val resolver = reactApplicationContext.contentResolver
    val options = BitmapFactory.Options().apply { inJustDecodeBounds = true }
    resolver.openInputStream(uri)?.use { BitmapFactory.decodeStream(it, null, options) }
    options.inJustDecodeBounds = false
    options.inSampleSize = (maxOf(options.outWidth, options.outHeight) / 64).coerceAtLeast(1)
    val bitmap = resolver.openInputStream(uri)?.use { BitmapFactory.decodeStream(it, null, options) }
      ?: return null
    val colors = try {
      WallpaperColors.fromBitmap(bitmap)
    } finally {
      bitmap.recycle()
    }
    val hsv = FloatArray(3)
    for (color in listOfNotNull(colors.primaryColor, colors.secondaryColor, colors.tertiaryColor)) {
      Color.colorToHSV(color.toArgb(), hsv)
      if (hsv[1] < 0.1f) continue
      hsv[1] = hsv[1].coerceAtMost(0.48f)
      hsv[2] = 1f
      return "#%06X".format(Color.HSVToColor(hsv) and 0xFFFFFF)
    }
    return null
  }

  override fun scan(promise: Promise) {
    worker.execute {
      try {
        val permission = if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU) {
          Manifest.permission.READ_MEDIA_AUDIO
        } else {
          Manifest.permission.READ_EXTERNAL_STORAGE
        }
        if (reactApplicationContext.checkSelfPermission(permission) != PackageManager.PERMISSION_GRANTED) {
          throw SecurityException("Audio access is required to scan the device.")
        }
        promise.resolve(readTracks())
      } catch (error: SecurityException) {
        promise.reject("E_AUDIO_PERMISSION", "Audio access was denied.", error)
      } catch (error: Exception) {
        promise.reject("E_MEDIA_STORE", "Could not read the device audio library.", error)
      }
    }
  }

  @Suppress("DEPRECATION")
  private fun readTracks(): WritableArray {
    val projection = mutableListOf(
      Media._ID, Media.TITLE, Media.ARTIST, Media.ALBUM, Media.DURATION,
      Media.DATA, Media.ALBUM_ID, Media.MIME_TYPE, Media.DATE_ADDED,
    )
    if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.R) projection.add(Media.BITRATE)

    val cursor = reactApplicationContext.contentResolver.query(
      Media.EXTERNAL_CONTENT_URI,
      projection.toTypedArray(),
      "${Media.DURATION} >= ?",
      arrayOf("15000"),
      null,
    ) ?: error("MediaStore returned no cursor")

    return cursor.use {
      val id = it.getColumnIndexOrThrow(Media._ID)
      val title = it.getColumnIndexOrThrow(Media.TITLE)
      val artist = it.getColumnIndexOrThrow(Media.ARTIST)
      val album = it.getColumnIndexOrThrow(Media.ALBUM)
      val duration = it.getColumnIndexOrThrow(Media.DURATION)
      val path = it.getColumnIndex(Media.DATA)
      val albumId = it.getColumnIndex(Media.ALBUM_ID)
      val mimeType = it.getColumnIndex(Media.MIME_TYPE)
      val dateAdded = it.getColumnIndexOrThrow(Media.DATE_ADDED)
      val bitrate = if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.R) it.getColumnIndex(Media.BITRATE) else -1
      val tracks = Arguments.createArray()
      while (it.moveToNext()) {
        if (Thread.currentThread().isInterrupted) throw InterruptedException()
        val mediaId = it.getLong(id)
        val artworkId = if (albumId >= 0) it.getLong(albumId) else 0L
        val row = Arguments.createArray()
        row.pushString(mediaId.toString())
        row.pushString(it.label(title) ?: it.label(path)?.substringAfterLast('/') ?: "Untitled")
        row.pushString(it.label(artist) ?: "Unknown artist")
        row.pushString(it.label(album) ?: "Unknown album")
        row.pushDouble(it.getDouble(duration))
        row.pushString(ContentUris.withAppendedId(Media.EXTERNAL_CONTENT_URI, mediaId).toString())
        row.pushString(if (artworkId > 0) ContentUris.withAppendedId(albumArt, artworkId).toString() else null)
        if (bitrate >= 0 && !it.isNull(bitrate)) row.pushDouble(it.getDouble(bitrate)) else row.pushNull()
        row.pushString(it.label(mimeType))
        row.pushDouble(it.getDouble(dateAdded))
        tracks.pushArray(row)
      }
      tracks
    }
  }

  private fun Cursor.label(column: Int): String? =
    if (column < 0) null else getString(column)?.trim()?.takeUnless {
      it.isEmpty() || it == MediaStore.UNKNOWN_STRING
    }

  override fun invalidate() {
    worker.shutdownNow()
    super.invalidate()
  }
}
