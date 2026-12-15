@file:androidx.annotation.OptIn(androidx.media3.common.util.UnstableApi::class)

package com.astra.offlineplayer.audio

import android.content.Context
import android.net.Uri
import android.os.Build
import android.provider.DocumentsContract
import android.provider.MediaStore
import androidx.media3.extractor.MpegAudioUtil
import androidx.media3.extractor.metadata.id3.BinaryFrame
import androidx.media3.extractor.metadata.id3.Id3Decoder
import androidx.media3.extractor.metadata.id3.TextInformationFrame
import com.facebook.react.bridge.Arguments
import java.io.DataInputStream
import java.io.File
import java.io.InputStream
import java.nio.ByteBuffer
import java.nio.ByteOrder
import kotlin.math.pow
import kotlin.math.roundToLong

internal object LocalTags {
  private const val LIMIT = 1024 * 1024
  private class Tags {
    var plain: String? = null
    var timed: String? = null
    var gain: String? = null
    var peak: String? = null
    fun field(name: String?, value: String) {
      when (name?.trim()?.uppercase()) {
        "REPLAYGAIN_TRACK_GAIN" -> gain = value
        "REPLAYGAIN_TRACK_PEAK" -> peak = value
      }
    }
  }

  fun gain(context: Context, uri: Uri): Float {
    val tags = read(context, uri)
    return multiplier(tags.gain, tags.peak)
  }

  fun multiplier(gainTag: String?, peakTag: String?): Float {
    val value = gainTag?.trim()?.lowercase()?.removeSuffix("db")?.trim()?.toDoubleOrNull()
      ?.takeIf { it in -60.0..30.0 } ?: return 1f
    val peak = peakTag?.trim()?.toDoubleOrNull()?.takeIf { it.isFinite() && it > 0 }
    return minOf(10.0.pow(value / 20), peak?.let { 1.0 / it } ?: Double.MAX_VALUE).toFloat()
  }

  private fun read(context: Context, uri: Uri): Tags {
    val tags = Tags()
    runCatching {
      DataInputStream(checkNotNull(context.contentResolver.openInputStream(uri)).buffered()).use { stream ->
        val header = ByteArray(10).also { stream.readFully(it) }
        when (String(header, 0, 4, Charsets.ISO_8859_1)) {
          "fLaC", "OggS" -> comments(header, stream, tags)
          else -> if (String(header, 0, 3) == "ID3") {
            val size = (6..9).fold(0) { total, index -> total * 128 + (header[index].toInt() and 127) }
            require(size in 1..16 * LIMIT)
            val bytes = header.copyOf(size + 10)
            stream.readFully(bytes, 10, size)
            val decoded = Id3Decoder { _, first, _, _, _ -> first == 85 || first == 83 || first == 84 }
              .decode(bytes, bytes.size) ?: return@use
            for (index in 0 until decoded.length()) {
              when (val frame = decoded[index]) {
                is TextInformationFrame -> tags.field(frame.description, frame.values.firstOrNull().orEmpty())
                is BinaryFrame -> runCatching {
                  when (frame.id) {
                    "USLT", "ULT" -> tags.plain = parse(frame.data, false, stream) ?: tags.plain
                    "SYLT", "SLT" -> tags.timed = parse(frame.data, true, stream) ?: tags.timed
                  }
                }
              }
            }
          }
        }
      }
    }
    return tags
  }

  private fun comments(header: ByteArray, stream: InputStream, tags: Tags) {
    val bytes = header + stream.bounded(LIMIT)
    val text = String(bytes, Charsets.ISO_8859_1)
    val offset = if (text.startsWith("fLaC")) {
      var block = 4
      while (block + 4 < bytes.size && (bytes[block].toInt() and 127) != 4) {
        if (bytes[block].toInt() < 0) return
        block += 4 + (ByteBuffer.wrap(bytes, block, 4).int and 0xffffff)
      }
      block + 4
    } else {
      val marker = listOf("\u0003vorbis", "OpusTags").firstOrNull { text.contains(it) } ?: return
      text.indexOf(marker) + marker.length
    }
    val buffer = ByteBuffer.wrap(bytes).order(ByteOrder.LITTLE_ENDIAN)
    buffer.position(offset)
    val vendor = buffer.int
    require(vendor in 0..buffer.remaining())
    buffer.position(buffer.position() + vendor)
    repeat(buffer.int.coerceIn(0, 4096)) {
      val length = buffer.int
      require(length in 0..buffer.remaining())
      val field = String(bytes, buffer.position(), length, Charsets.UTF_8)
      buffer.position(buffer.position() + length)
      tags.field(field.substringBefore('='), field.substringAfter('=', ""))
    }
  }

  private fun parse(bytes: ByteArray, synced: Boolean, stream: DataInputStream): String? {
    require(bytes.size in 5..LIMIT)
    val encoding = bytes[0].toInt()
    var charset = listOf(Charsets.ISO_8859_1, Charsets.UTF_16, Charsets.UTF_16BE, Charsets.UTF_8)[encoding]
    val width = if (encoding in 1..2) 2 else 1
    var offset = if (synced) 6 else 4
    fun field(terminated: Boolean = true): String {
      val start = offset
      while (offset + width <= bytes.size) {
        if (terminated && bytes[offset].toInt() == 0 && (width == 1 || bytes[offset + 1].toInt() == 0)) break
        offset += width
      }
      if (encoding == 1 && offset - start >= 2) {
        if (bytes[start].toInt() == -1) charset = Charsets.UTF_16LE
        else if (bytes[start].toInt() == -2) charset = Charsets.UTF_16BE
      }
      val value = String(bytes, start, offset - start, charset).trim('\u0000', '\ufeff')
      if (terminated) offset += width
      return value
    }
    field()
    if (!synced) return field(false).trim().ifEmpty { null }
    val factor = when (bytes[4].toInt()) {
      2 -> 1.0
      1 -> {
        stream.mark(4096)
        val header = MpegAudioUtil.Header()
        var bits = stream.readInt()
        var skipped = 0
        while (!header.setForHeaderData(bits) && skipped++ < 2048) bits = (bits shl 8) or stream.readUnsignedByte()
        stream.reset()
        require(header.sampleRate > 0)
        1000.0 * header.samplesPerFrame / header.sampleRate
      }
      else -> return null
    }
    return buildString {
      while (offset < bytes.size) {
        val content = field().trim().replace(Regex("[\r\n]+"), " ")
        if (offset + 4 > bytes.size) break
        val time = ((ByteBuffer.wrap(bytes, offset, 4).int.toLong() and 0xffffffffL) * factor).roundToLong()
        offset += 4
        if (content.isNotBlank()) append("[%02d:%02d.%03d]%s\n".format(java.util.Locale.ROOT,
          time / 60000, time / 1000 % 60, time % 1000, content))
      }
    }.ifEmpty { null }
  }

  private fun InputStream.bounded(limit: Int): ByteArray {
    val buffer = ByteArray(limit)
    var used = 0
    while (used < limit) {
      val count = read(buffer, used, limit - used)
      if (count <= 0) break
      used += count
    }
    return buffer.copyOf(used)
  }

  fun lyrics(context: Context, uri: Uri) = Arguments.createMap().apply {
    val embedded = read(context, uri)
    putString("embedded", embedded.timed ?: embedded.plain)
    putString("sidecar", runCatching { sidecar(context, uri) }.getOrNull())
  }

  @Suppress("DEPRECATION")
  private fun sidecar(context: Context, uri: Uri): String? {
    val resolver = context.contentResolver
    val fields = mutableListOf(MediaStore.MediaColumns.DISPLAY_NAME, MediaStore.MediaColumns.DATA)
    if (Build.VERSION.SDK_INT >= 29) fields.addAll(listOf("relative_path", "volume_name"))
    resolver.query(uri, fields.toTypedArray(), null, null, null)?.use { cursor ->
      if (!cursor.moveToFirst()) return null
      val fileName = cursor.getString(0).substringBeforeLast('.') + ".lrc"
      require('/' !in fileName)
      val directory = cursor.getString(1)?.let { File(it).parentFile }
      if (directory != null) runCatching {
        File(directory, fileName).inputStream().use { return String(it.bounded(LIMIT), Charsets.UTF_8) }
      }
      if (Build.VERSION.SDK_INT >= 29) {
        val path = cursor.getString(2) ?: return null
        val volume = cursor.getString(3).let { if (it == "external_primary") "primary" else it }
        val document = "$volume:$path$fileName"
        for (permission in resolver.persistedUriPermissions) {
          val tree = permission.uri
          if (!permission.isReadPermission || tree.authority != "com.android.externalstorage.documents") continue
          runCatching {
            val root = DocumentsContract.getTreeDocumentId(tree)
            if (document.startsWith(root.trimEnd('/') + "/", true) || (root.endsWith(':') && document.startsWith(root, true))) {
              val child = DocumentsContract.buildDocumentUriUsingTree(tree, document)
              resolver.openInputStream(child)?.use { return String(it.bounded(LIMIT), Charsets.UTF_8) }
            }
          }
        }
      }
    }
    return null
  }
}
