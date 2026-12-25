package com.astra.offlineplayer.video

import android.content.Context
import android.content.Intent
import android.content.pm.PackageManager
import android.net.Uri
import android.os.Build
import android.provider.MediaStore
import android.provider.DocumentsContract
import android.provider.OpenableColumns
import java.io.FileNotFoundException
import org.json.JSONObject

internal data class VideoFile(val uri: Uri, val title: String, val durable: Boolean, val nearby: List<Uri>)
internal data class History(val uri: String, val title: String, val position: Long, val duration: Long,
  val completed: Boolean, val updated: Long)

internal fun Context.videoHistory() = getSharedPreferences("video_history", Context.MODE_PRIVATE)
internal fun Context.videoSettings() = getSharedPreferences("video_settings", Context.MODE_PRIVATE)

internal fun Context.history(uri: String): History? {
  val json = videoHistory().getString(uri, null) ?: return null
  return runCatching {
    val data = JSONObject(json)
    History(uri, data.getString("title"), data.getLong("position"), data.getLong("duration"),
      data.getBoolean("completed"), data.getLong("updated"))
  }.getOrNull()
}

internal fun Context.record(file: VideoFile, position: Long, duration: Long, completed: Boolean) {
  if (position <= 0 && !completed && duration <= 0) return
  val data = JSONObject().put("title", file.title).put("position", position)
    .put("duration", duration.coerceAtLeast(0)).put("completed", completed)
    .put("updated", System.currentTimeMillis())
  videoHistory().edit().putString(file.uri.toString(), data.toString()).apply()
}

internal fun Context.hasVideoAccess(): Boolean {
  val permission = if (Build.VERSION.SDK_INT >= 33) android.Manifest.permission.READ_MEDIA_VIDEO
    else android.Manifest.permission.READ_EXTERNAL_STORAGE
  return checkSelfPermission(permission) == PackageManager.PERMISSION_GRANTED
}

internal fun Context.localVideo(uri: Uri, flags: Int): VideoFile {
  require(uri.scheme == "content" && !uri.authority.isNullOrBlank())
  val read = Intent.FLAG_GRANT_READ_URI_PERMISSION
  if (flags and read != 0 && flags and Intent.FLAG_GRANT_PERSISTABLE_URI_PERMISSION != 0) {
    runCatching { contentResolver.takePersistableUriPermission(uri, read) }
  }
  contentResolver.openAssetFileDescriptor(uri, "r")?.use { } ?: throw FileNotFoundException()
  val name = runCatching {
    contentResolver.query(uri, arrayOf(OpenableColumns.DISPLAY_NAME), null, null, null)?.use {
      if (it.moveToFirst()) it.getString(0) else null
    }
  }.getOrNull()
  val durable = (uri.authority == MediaStore.AUTHORITY && uri.pathSegments.getOrNull(1) == "video" && hasVideoAccess()) ||
    contentResolver.persistedUriPermissions.any { it.uri == uri && it.isReadPermission }
  return VideoFile(uri, name ?: uri.lastPathSegment.orEmpty(), durable,
    runCatching { nearbySubtitles(uri, name) }.getOrDefault(emptyList()))
}

private fun Context.nearbySubtitles(uri: Uri, name: String?): List<Uri> {
  if (name.isNullOrEmpty() || '/' in name) return emptyList()
  val provider = "com.android.externalstorage.documents"
  val path = when {
    uri.authority == provider -> DocumentsContract.getDocumentId(uri)
    uri.authority == MediaStore.AUTHORITY && Build.VERSION.SDK_INT >= 29 ->
      contentResolver.query(uri, arrayOf("volume_name", "relative_path"), null, null, null)?.use {
        if (!it.moveToFirst()) return emptyList()
        val volume = it.getString(0).let { value -> if (value == "external_primary") "primary" else value }
        "$volume:${it.getString(1)}$name"
      }
    else -> null
  } ?: return emptyList()
  val tree = contentResolver.persistedUriPermissions.firstOrNull { grant ->
    grant.isReadPermission && grant.uri.authority == provider && DocumentsContract.isTreeUri(grant.uri) &&
      DocumentsContract.getTreeDocumentId(grant.uri).let { root ->
        path.startsWith(if (root.endsWith(':')) root else root.trimEnd('/') + "/", true)
      }
  }?.uri ?: return emptyList()
  return listOf("srt", "vtt").mapNotNull { extension ->
    val child = DocumentsContract.buildDocumentUriUsingTree(tree, path.substringBeforeLast('.') + "." + extension)
    runCatching { contentResolver.openAssetFileDescriptor(child, "r")?.use { child } }.getOrNull()
  }
}

internal fun documentIntent(subtitle: Boolean) = Intent(Intent.ACTION_OPEN_DOCUMENT)
  .addCategory(Intent.CATEGORY_OPENABLE)
  .setType(if (subtitle) "*/*" else "video/*")
  .putExtra(Intent.EXTRA_LOCAL_ONLY, true)
  .addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION or Intent.FLAG_GRANT_PERSISTABLE_URI_PERMISSION)
