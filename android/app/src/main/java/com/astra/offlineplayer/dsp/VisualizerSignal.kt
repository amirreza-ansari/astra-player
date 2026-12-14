package com.astra.offlineplayer.dsp

import kotlin.math.ln
import kotlin.math.max
import kotlin.math.min
import kotlin.math.pow
import kotlin.math.sqrt

internal class VisualizerSignal {
  private val bands = 48
  private val samples = 256
  val frame = FloatArray(bands + samples + 1)
  private val edges = IntArray(bands + 1)
  private var previousSize = 0
  private var previousRate = 0

  fun spectrum(fft: ByteArray, rateMilliHz: Int) {
    val bins = fft.size / 2
    if (bins < 2 || rateMilliHz <= 0) return
    val binHz = rateMilliHz / (1000.0 * fft.size)
    if (previousSize != fft.size || previousRate != rateMilliHz) {
      val limit = min(bins.toDouble(), 20000.0 / binHz).coerceAtLeast(2.0)
      for (index in edges.indices) {
        edges[index] = limit.pow(index.toDouble() / bands).toInt().coerceIn(1, bins - 1)
      }
      previousSize = fft.size
      previousRate = rateMilliHz
    }
    var bass = 0f
    for (band in 0 until bands) {
      var power = 0
      val start = edges[band]
      val end = max(start + 1, edges[band + 1])
      for (bin in start until end) {
        val real = fft[2 * bin].toInt()
        val imaginary = fft[2 * bin + 1].toInt()
        power = max(power, real * real + imaginary * imaginary)
      }
      val level = (ln(1.0 + sqrt(power.toDouble())) / ln(129.0)).coerceAtMost(1.0).toFloat()
      frame[band] = level
      if (start * binHz <= 200) bass = max(bass, level)
    }
    frame[bands + samples] = bass
  }

  fun waveform(bytes: ByteArray) {
    if (bytes.isEmpty()) return
    for (index in 0 until samples) {
      val start = index * bytes.size / samples
      val end = max(start + 1, (index + 1) * bytes.size / samples)
      var sum = 0
      for (offset in start until end) sum += (bytes[offset].toInt() and 255) - 128
      frame[bands + index] = sum / (128f * (end - start))
    }
  }
}
