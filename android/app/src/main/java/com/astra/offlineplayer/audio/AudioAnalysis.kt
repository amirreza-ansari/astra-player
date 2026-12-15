package com.astra.offlineplayer.audio

import android.content.Context
import android.media.AudioFormat
import android.media.MediaCodec
import android.media.MediaExtractor
import android.media.MediaFormat
import android.net.Uri
import java.nio.ByteBuffer
import java.nio.ByteOrder
import kotlin.math.*
import kotlinx.coroutines.currentCoroutineContext
import kotlinx.coroutines.ensureActive

internal object AudioAnalysis {
  data class Pcm(val samples: ShortArray, val rate: Int, val channels: Int) {
    val frames get() = samples.size / channels
    fun silence(leading: Boolean): Int {
      val window = max(1, rate / 100)
      var quiet = 0
      while (quiet + window <= frames) {
        val first = (if (leading) quiet else frames - quiet - window) * channels
        var energy = 0.0
        for (index in first until first + window * channels) {
          val value = samples[index].toInt()
          energy += value * value
        }
        if (energy > 64.0 * 64 * window * channels) break
        quiet += window
      }
      return if (quiet >= rate / 5) max(0, quiet - window) else 0
    }
  }

  suspend fun decode(context: Context, uri: Uri, startMs: Long, lengthMs: Int): Pcm {
    val extractor = MediaExtractor()
    var decoder: MediaCodec? = null
    try {
      extractor.setDataSource(context, uri, null)
      val track = (0 until extractor.trackCount).first {
        extractor.getTrackFormat(it).getString(MediaFormat.KEY_MIME)?.startsWith("audio/") == true
      }
      extractor.selectTrack(track)
      val format = extractor.getTrackFormat(track)
      val mime = checkNotNull(format.getString(MediaFormat.KEY_MIME))
      if (startMs > 0) extractor.seekTo(startMs * 1000, MediaExtractor.SEEK_TO_PREVIOUS_SYNC)
      var rate = format.getInteger(MediaFormat.KEY_SAMPLE_RATE)
      var channels = format.getInteger(MediaFormat.KEY_CHANNEL_COUNT)
      fun allocate(): ShortArray {
        require(channels in 1..2 && rate in 8000..192000)
        val count = rate.toLong() * channels * lengthMs / 1000
        require(count in 1..6_000_000)
        return ShortArray(count.toInt())
      }
      var samples = allocate()
      var used = 0
      fun consume(buffer: ByteBuffer, time: Long) {
        val data = buffer.order(ByteOrder.LITTLE_ENDIAN).asShortBuffer()
        val skip = ((startMs * 1000 - time).coerceAtLeast(0) * rate / 1_000_000 * channels)
        if (skip >= data.remaining()) return
        data.position(skip.toInt())
        val count = min(data.remaining(), samples.size - used)
        data.get(samples, used, count)
        used += count
      }
      if (mime == MediaFormat.MIMETYPE_AUDIO_RAW) {
        if (format.containsKey(MediaFormat.KEY_PCM_ENCODING)) require(format.getInteger(MediaFormat.KEY_PCM_ENCODING) == AudioFormat.ENCODING_PCM_16BIT)
        val raw = ByteBuffer.allocateDirect(256 * 1024)
        while (used < samples.size) {
          currentCoroutineContext().ensureActive()
          raw.clear()
          val size = extractor.readSampleData(raw, 0)
          if (size < 0) break
          raw.limit(size)
          consume(raw, extractor.sampleTime)
          if (!extractor.advance()) break
        }
      } else {
        val codec = MediaCodec.createDecoderByType(mime)
        decoder = codec
        codec.configure(format, null, null, 0)
        codec.start()
        val info = MediaCodec.BufferInfo()
        var done = false
        var stalled = 0
        while (used < samples.size && stalled < 150) {
          currentCoroutineContext().ensureActive()
          val input = if (done) -1 else codec.dequeueInputBuffer(3000)
          if (input >= 0) {
            val size = extractor.readSampleData(checkNotNull(codec.getInputBuffer(input)), 0)
            if (size < 0) {
              done = true
              codec.queueInputBuffer(input, 0, 0, 0, MediaCodec.BUFFER_FLAG_END_OF_STREAM)
            } else {
              codec.queueInputBuffer(input, 0, size, extractor.sampleTime, 0)
              extractor.advance()
            }
          }
          val output = codec.dequeueOutputBuffer(info, 5000)
          if (output == MediaCodec.INFO_OUTPUT_FORMAT_CHANGED) {
            val actual = codec.outputFormat
            rate = actual.getInteger(MediaFormat.KEY_SAMPLE_RATE)
            channels = actual.getInteger(MediaFormat.KEY_CHANNEL_COUNT)
            if (actual.containsKey(MediaFormat.KEY_PCM_ENCODING)) require(actual.getInteger(MediaFormat.KEY_PCM_ENCODING) == AudioFormat.ENCODING_PCM_16BIT)
            if (used == 0) samples = allocate()
          } else if (output >= 0) {
            stalled = 0
            codec.getOutputBuffer(output)?.let { consume(it, info.presentationTimeUs) }
            codec.releaseOutputBuffer(output, false)
            if (info.flags and MediaCodec.BUFFER_FLAG_END_OF_STREAM != 0) break
          } else if (input < 0) stalled++
        }
      }
      return Pcm(if (used == samples.size) samples else samples.copyOf(used), rate, channels)
    } finally {
      runCatching { decoder?.release() }
      extractor.release()
    }
  }

  suspend fun bpm(context: Context, uri: Uri): Int {
    return estimate(decode(context, uri, 2500, 24000))
  }

  fun estimate(pcm: Pcm): Int {
    val block = pcm.rate * pcm.channels / 100
    val onsets = DoubleArray(pcm.samples.size / block)
    if (onsets.size < 600) return 0
    var previous = 0.0
    for (index in onsets.indices) {
      var energy = 0.0
      for (sample in index * block until (index + 1) * block) {
        val level = pcm.samples[sample].toInt()
        energy += level * level
      }
      val envelope = ln(1 + sqrt(energy / block))
      onsets[index] = max(0.0, envelope - previous)
      previous = envelope
    }
    val total = onsets.sumOf { it * it }
    if (total < 0.01) return 0
    fun correlation(lag: Int): Double {
      var sum = 0.0
      for (index in lag until onsets.size) sum += onsets[index] * onsets[index - lag]
      return sum / total
    }
    val scores = (30..100).associateWith { correlation(it) + 0.4 * correlation(it * 2) }
    val best = scores.maxBy { it.value }
    if (best.value < 0.14 || best.value < scores.values.average() * 1.5) return 0
    return (6000.0 / best.key).roundToInt()
  }
}
