package com.astra.offlineplayer.library

import android.Manifest
import android.content.ContentUris
import android.content.pm.PackageManager
import android.database.Cursor
import android.net.Uri
import android.os.Build
import android.provider.MediaStore
import android.provider.MediaStore.Audio.Media
import com.facebook.react.bridge.Arguments
import com.facebook.react.bridge.Promise
import com.facebook.react.bridge.ReactApplicationContext
import com.facebook.react.bridge.WritableArray
import java.util.concurrent.Executors
import java.util.concurrent.atomic.AtomicLong

class MediaStoreScanner(context: ReactApplicationContext) : NativeMediaStoreSpec(context) {
  private val worker = Executors.newSingleThreadExecutor()
  private val documents = BackupDocuments(context, worker)

  override fun initialize() {
    super.initialize()
    reactApplicationContext.addActivityEventListener(documents)
  }

  override fun saveBackup(json: String, promise: Promise) {
    documents.pick(json, promise)
  }

  override fun openBackup(promise: Promise) {
    documents.pick(null, promise)
  }

  override fun openLrc(promise: Promise) {
    documents.pick(null, promise, lyrics = true)
  }

  override fun saveLrc(text: String, promise: Promise) {
    documents.pick(text, promise, lyrics = true)
  }

  private val albumArt = Uri.parse("content://media/external/audio/albumart")

  private val artwork = PlayerArtwork(context)
  private val previews = PlayerArtwork(context, preview = true)
  private val previewWorker = Executors.newSingleThreadExecutor()
  private val previewRequest = AtomicLong()
  private val artworkRequest = AtomicLong()

  override fun getPreviewArtwork(trackUri: String, albumUri: String?, promise: Promise) {
    val request = previewRequest.incrementAndGet()
    previewWorker.execute {
      try {
        promise.resolve(if (request == previewRequest.get()) previews.load(trackUri, albumUri) else null)
      } catch (_: Exception) {
        promise.resolve(null)
      }
    }
  }

  override fun getPlayerArtwork(trackUri: String, albumUri: String?, promise: Promise) {
    val request = artworkRequest.incrementAndGet()
    worker.execute {
      try {
        promise.resolve(if (request == artworkRequest.get()) artwork.load(trackUri, albumUri) else null)
      } catch (_: Exception) {
        promise.resolve(null)
      }
    }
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
      Media.TRACK, Media.DATE_MODIFIED, Media.SIZE,
    )
    if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.R) projection.add(Media.BITRATE)
    if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.Q) {
      projection.add(Media.VOLUME_NAME)
      projection.add(Media.RELATIVE_PATH)
    }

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
      val volume = if (Build.VERSION.SDK_INT >= 29) it.getColumnIndex(Media.VOLUME_NAME) else -1
      val relative = if (Build.VERSION.SDK_INT >= 29) it.getColumnIndex(Media.RELATIVE_PATH) else -1
      val albumId = it.getColumnIndex(Media.ALBUM_ID)
      val mimeType = it.getColumnIndex(Media.MIME_TYPE)
      val dateAdded = it.getColumnIndexOrThrow(Media.DATE_ADDED)
      val bitrate = if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.R) it.getColumnIndex(Media.BITRATE) else -1
      val number = it.getColumnIndexOrThrow(Media.TRACK)
      val modified = it.getColumnIndexOrThrow(Media.DATE_MODIFIED)
      val size = it.getColumnIndexOrThrow(Media.SIZE)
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
        row.pushString(if (artworkId > 0) artworkId.toString() else null)
        if (it.isNull(number)) row.pushNull() else row.pushInt(it.getInt(number))
        row.pushString("${it.getLong(modified)}:${it.getLong(size)}")
        val storage = it.label(volume)
        val directory = if (relative >= 0) it.getString(relative) else null
        row.pushString(if (storage != null && directory != null) {
          "$storage:/${directory.trim('/')}"
        } else it.label(path)?.substringBeforeLast('/'))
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
    previewRequest.incrementAndGet()
    previewWorker.shutdown()
    reactApplicationContext.removeActivityEventListener(documents)
    documents.close()
    worker.shutdownNow()
    super.invalidate()
  }
}
