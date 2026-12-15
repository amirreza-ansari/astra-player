@file:androidx.annotation.OptIn(androidx.media3.common.util.UnstableApi::class)

package com.astra.offlineplayer.audio

import android.content.Context
import androidx.media3.common.C
import androidx.media3.common.audio.AudioProcessor
import androidx.media3.common.audio.BaseAudioProcessor
import androidx.media3.exoplayer.DefaultRenderersFactory
import androidx.media3.exoplayer.audio.AudioSink
import androidx.media3.exoplayer.audio.DefaultAudioSink
import androidx.media3.exoplayer.audio.ForwardingAudioSink
import java.nio.ByteBuffer
import kotlin.math.*
import kotlinx.coroutines.*

internal class BoundaryMixer(private val context: Context) {
  private data class Overlap(val head: AudioAnalysis.Pcm, val first: Int, val startUs: Long, val endUs: Long)
  private data class Plan(val key: String?, val next: String?, val gain: Float, val nextGain: Float, val overlap: Overlap?)
  private val scope = CoroutineScope(SupervisorJob() + Dispatchers.IO)
  private var worker: Job? = null
  private var selection = ""
  @Volatile private var plan = Plan(null, null, 1f, 1f, null)

  fun select(current: Entry?, next: Entry?, seconds: Int, normalize: Boolean, position: Long, playing: Boolean) {
    val album = current?.data?.optString("albumId", "").orEmpty()
    val number = current?.data?.optInt("trackNumber") ?: 0
    val consecutive = album.isNotEmpty() && album == next?.data?.optString("albumId") &&
      (number == 0 || next.data.optInt("trackNumber") in listOf(0, number + 1))
    val fade = if (playing && !consecutive && next != null && next.key != current?.key) seconds else 0
    val signature = listOf(current?.key, next?.key, fade, normalize).joinToString(":")
    if (signature == selection) return
    selection = signature
    worker?.cancel()
    val old = plan
    val initial = if (!normalize) 1f else when (current?.key) {
      old.key -> old.gain
      old.next -> old.nextGain
      else -> 1f
    }
    plan = Plan(current?.key, next?.key, initial, 1f, null)
    if (current == null || (!normalize && fade == 0)) return
    worker = scope.launch {
      val gain = if (normalize) LocalTags.gain(context, current.uri) else 1f
      val nextGain = if (normalize && next != null) LocalTags.gain(context, next.uri) else 1f
      ensureActive()
      val base = Plan(current.key, next?.key, gain, nextGain, null)
      plan = base
      if (fade == 0 || next == null) return@launch
      val overlap = runCatching {
        val tail = AudioAnalysis.decode(context, current.uri, max(0, current.duration - 3000), 3000)
        val head = AudioAnalysis.decode(context, next.uri, 0, fade * 1000 + 3000)
        val first = head.silence(true)
        val end = current.duration * 1000 - tail.silence(false) * 1_000_000L / tail.rate
        val length = minOf(fade * 1_000_000L, (head.frames - first) * 1_000_000L / head.rate,
          end / 2, next.duration * 500, end - position * 1000)
        require(length >= 250_000)
        Overlap(head, first, end - length, end)
      }.getOrNull()
      ensureActive()
      plan = base.copy(overlap = overlap)
    }
  }

  fun close() {
    scope.cancel()
    plan = Plan(null, null, 1f, 1f, null)
  }

  fun renderers() = object : DefaultRenderersFactory(context) {
    override fun buildAudioSink(context: Context, enableFloatOutput: Boolean, enableAudioTrackPlaybackParams: Boolean): AudioSink {
      val effect = Processor()
      val chain = object : DefaultAudioSink.DefaultAudioProcessorChain(effect) {
        override fun getSkippedOutputFrameCount() = super.getSkippedOutputFrameCount() + effect.skipped
      }
      val sink = DefaultAudioSink.Builder(context).setAudioProcessorChain(chain).build()
      return object : ForwardingAudioSink(sink) {
        private var offset = C.TIME_UNSET
        override fun setOutputStreamOffsetUs(offsetUs: Long) {
          if (offset != C.TIME_UNSET && offset != offsetUs) effect.advance()
          offset = offsetUs
          super.setOutputStreamOffsetUs(offsetUs)
        }
        override fun handleBuffer(buffer: ByteBuffer, presentationTimeUs: Long, encodedAccessUnitCount: Int): Boolean {
          effect.timeUs = presentationTimeUs - (if (offset == C.TIME_UNSET) 0L else offset)
          return super.handleBuffer(buffer, presentationTimeUs, encodedAccessUnitCount)
        }
        override fun flush() {
          offset = C.TIME_UNSET
          effect.discard()
          super.flush()
        }
      }
    }
  }

  private inner class Processor : BaseAudioProcessor() {
    var timeUs = 0L
    var skipped = 0L
    private var consumedUs = 0L
    private var skipUntil = 0L
    private var rendered: Plan? = null
    private var incoming: String? = null
    private var level = 1f

    fun advance() {
      val previous = rendered ?: return
      incoming = previous.next
      skipUntil = consumedUs
      consumedUs = 0
      level = previous.nextGain
    }

    fun discard() {
      incoming = null
      skipUntil = 0
      consumedUs = 0
      rendered = null
    }

    override fun onFlush() { skipped = 0 }

    override fun onConfigure(format: AudioProcessor.AudioFormat): AudioProcessor.AudioFormat =
      if (format.encoding == C.ENCODING_PCM_16BIT) format else AudioProcessor.AudioFormat.NOT_SET

    override fun queueInput(inputBuffer: ByteBuffer) {
      if (!inputBuffer.hasRemaining()) return
      val latest = plan
      if (incoming == latest.key) incoming = null
      val active = if (incoming != null) rendered ?: latest else latest
      rendered = active
      val gain = if (incoming == null) active.gain else active.nextGain
      val overlap = if (incoming == null) active.overlap else null
      val rate = inputAudioFormat.sampleRate
      val channels = inputAudioFormat.channelCount
      val bytes = channels * 2
      val output = replaceOutputBuffer(inputBuffer.remaining())
      if (gain == 1f && level == 1f && skipUntil == 0L && overlap == null) {
        output.put(inputBuffer).flip()
        return
      }
      var frame = 0
      while (inputBuffer.remaining() >= bytes) {
        val time = timeUs + frame++ * 1_000_000L / rate
        if ((skipUntil > 0 && time < skipUntil) || (overlap != null && time >= overlap.endUs && consumedUs > 0)) {
          inputBuffer.position(inputBuffer.position() + bytes)
          skipped++
          continue
        }
        skipUntil = 0
        level += (gain - level).coerceIn(-0.001f, 0.001f)
        if (overlap != null && time in overlap.startUs until overlap.endUs) {
          val head = overlap.head
          val elapsed = time - overlap.startUs
          val sample = min(head.frames - 1, overlap.first + (elapsed * head.rate / 1_000_000).toInt())
          val angle = elapsed.toDouble() / (overlap.endUs - overlap.startUs) * PI / 2
          val outgoing = cos(angle) * level
          val incomingGain = sin(angle) * active.nextGain
          for (channel in 0 until channels) {
            val other = head.samples[sample * head.channels + channel % head.channels]
            val value = inputBuffer.short * outgoing + other * incomingGain
            output.putShort(value.roundToInt().coerceIn(-32768, 32767).toShort())
          }
          consumedUs = (sample + 1L) * 1_000_000 / head.rate
        } else {
          repeat(channels) {
            output.putShort((inputBuffer.short * level).roundToInt().coerceIn(-32768, 32767).toShort())
          }
        }
      }
      output.flip()
    }
  }
}
