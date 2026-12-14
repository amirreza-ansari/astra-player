@file:Suppress("DEPRECATION")

package com.astra.offlineplayer.dsp

import android.media.audiofx.AudioEffect
import android.media.audiofx.BassBoost
import android.media.audiofx.Equalizer
import android.media.audiofx.Virtualizer
import android.util.Log
import com.facebook.react.bridge.Arguments
import java.io.Closeable

internal class SessionEffects(sessionId: Int) : Closeable {
  private data class Band(val slot: Int, val frequencyHz: Double, val indices: List<Int>)

  private var bands = emptyList<Band>()
  private var minimum = -1500
  private var maximum = 1500
  private var previous: DspSettings? = null

  private var equalizer = attach({ Equalizer(0, sessionId) }) {
    val count = numberOfBands.toInt()
    val range = bandLevelRange
    minimum = maxOf(-1500, range[0].toInt())
    maximum = minOf(1500, range[1].toInt())
    check(count > 0 && minimum < maximum)
    val controls = if (count >= 10) 10 else minOf(5, count)
    bands = (0 until count).groupBy { it * controls / count }.map { (index, indices) ->
      val slot = (index + 1) * 10 / controls - 1
      val center = getCenterFreq(indices[indices.size / 2].toShort()) / 1000.0
      Band(slot, center, indices)
    }
  }
  private var bass = attach({ BassBoost(0, sessionId) }) { check(strengthSupported) }
  private var spatial = attach({ Virtualizer(0, sessionId) }) { check(strengthSupported) }

  private fun <Effect : AudioEffect> attach(create: () -> Effect, inspect: Effect.() -> Unit): Effect? {
    val effect = try {
      create()
    } catch (error: RuntimeException) {
      Log.w("AstraDSP", "Effect unavailable", error)
      return null
    }
    return effect.tryApply(inspect)
  }

  private fun <Effect : AudioEffect> Effect.tryApply(change: Effect.() -> Unit): Effect? {
    return try {
      change()
      this
    } catch (error: RuntimeException) {
      Log.w("AstraDSP", "Cannot control ${javaClass.simpleName}", error)
      runCatching { release() }
      null
    }
  }

  private fun AudioEffect.enable(active: Boolean) {
    check(setEnabled(active) == AudioEffect.SUCCESS)
  }

  fun configure(settings: DspSettings): Boolean {
    val before = previous
    val enableChanged = before?.enabled != settings.enabled
    val count = effectCount()
    if (enableChanged || before?.levels != settings.levels) {
      equalizer = equalizer?.tryApply {
        if (settings.enabled) {
          for (band in bands) {
            val level = settings.levels[band.slot]
            if (!enableChanged && before?.levels?.get(band.slot) == level) continue
            for (index in band.indices) {
              setBandLevel(index.toShort(), level.coerceIn(minimum, maximum).toShort())
            }
          }
        }
        if (enableChanged) enable(settings.enabled)
      }
    }
    if (enableChanged || before?.bassBoost != settings.bassBoost) {
      bass = bass?.tryApply {
        val active = settings.enabled && settings.bassBoost > 0
        if (active) setStrength(settings.bassBoost.toShort())
        enable(active)
      }
    }
    if (enableChanged || before?.virtualizer != settings.virtualizer) {
      spatial = spatial?.tryApply {
        val active = settings.enabled && settings.virtualizer > 0
        if (active) setStrength(settings.virtualizer.toShort())
        enable(active)
      }
    }
    previous = settings
    return count != effectCount()
  }

  private fun effectCount() = listOfNotNull(equalizer, bass, spatial).size

  fun capabilities() = Arguments.createMap().apply {
    putBoolean("connected", true)
    putArray("bands", Arguments.createArray().apply {
      if (equalizer != null) for (band in bands) {
        pushMap(Arguments.createMap().apply {
          putInt("slot", band.slot)
          putDouble("frequencyHz", band.frequencyHz)
        })
      }
    })
    putInt("minLevel", minimum)
    putInt("maxLevel", maximum)
    putBoolean("bassBoost", bass != null)
    putBoolean("virtualizer", spatial != null)
  }

  override fun close() {
    for (effect in listOfNotNull(equalizer, bass, spatial)) {
      runCatching { effect.release() }
    }
  }
}
